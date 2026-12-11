import * as path from 'node:path';

import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';
import { Construct } from 'constructs';

export interface PhotoStackProps extends cdk.StackProps {
	/** Website origins allowed to read the manifest from the CDN (CORS). */
	allowedOrigins: string[];
	/** Lambda code. Defaults to the bundle built by `npm run build:lambda`; tests pass something small. */
	code?: lambda.Code;
}

/**
 * Photo storage and processing:
 *
 *   originals/*      private uploads (never served)
 *   thumbs/*         400px renditions         -> served via CloudFront
 *   display/*        3000px renditions        -> served via CloudFront
 *   meta/*           per-photo metadata       (private; input to the manifest)
 *   manifest.json    gallery index            -> served via CloudFront
 *
 * The bucket is fully private. CloudFront reads it through origin access control and only has routes for
 * thumbs/, display/ and manifest.json; every other path is answered with 403 at the edge.
 */
export class PhotoStack extends cdk.Stack {
	constructor(scope: Construct, id: string, props: PhotoStackProps) {
		super(scope, id, props);

		const bucket = new s3.Bucket(this, 'PhotoBucket', {
			blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
			encryption: s3.BucketEncryption.S3_MANAGED,
			enforceSSL: true,
			objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_ENFORCED,
			// These are the only copies of the photos: never delete the bucket with the stack.
			removalPolicy: cdk.RemovalPolicy.RETAIN,
			lifecycleRules: [{ abortIncompleteMultipartUploadAfter: cdk.Duration.days(7) }],
		});

		// ---- Thumbnail / manifest Lambda ----------------------------------------------------------------
		const processor = new lambda.Function(this, 'PhotoProcessor', {
			description: 'Creates thumbnail and display renditions and updates the gallery manifest',
			runtime: lambda.Runtime.NODEJS_22_X,
			architecture: lambda.Architecture.ARM_64,
			handler: 'index.handler',
			code: props.code ?? lambda.Code.fromAsset(path.join(__dirname, '../lambda/photo-processor/dist')),
			// ~30MB originals decode to hundreds of MB of pixels; 2GB is comfortable and costs fractions of a cent.
			memorySize: 2048,
			timeout: cdk.Duration.minutes(2),
			environment: { BUCKET_NAME: bucket.bucketName },
			logGroup: new logs.LogGroup(this, 'PhotoProcessorLogs', {
				retention: logs.RetentionDays.ONE_MONTH,
				removalPolicy: cdk.RemovalPolicy.DESTROY,
			}),
		});

		// Least privilege: read originals, write only derived objects, never modify originals.
		const arn = (pattern: string): string => bucket.arnForObjects(pattern);
		processor.addToRolePolicy(
			new iam.PolicyStatement({
				sid: 'ReadOriginalsAndMetadata',
				actions: ['s3:GetObject'],
				resources: [arn('originals/*'), arn('meta/*'), arn('manifest.json')],
			}),
		);
		processor.addToRolePolicy(
			new iam.PolicyStatement({
				sid: 'WriteDerivedObjects',
				actions: ['s3:PutObject'],
				resources: [arn('thumbs/*'), arn('display/*'), arn('meta/*'), arn('manifest.json')],
			}),
		);
		processor.addToRolePolicy(
			new iam.PolicyStatement({
				sid: 'DeleteDerivedObjects',
				actions: ['s3:DeleteObject'],
				resources: [arn('thumbs/*'), arn('display/*'), arn('meta/*')],
			}),
		);
		// Without ListBucket, S3 answers 403 (not 404) for a missing manifest, which the Lambda must tell apart.
		processor.addToRolePolicy(
			new iam.PolicyStatement({
				sid: 'ListBucket',
				actions: ['s3:ListBucket'],
				resources: [bucket.bucketArn],
			}),
		);

		// Only originals/ triggers the Lambda, so its own output can never re-trigger it.
		bucket.addEventNotification(s3.EventType.OBJECT_CREATED, new s3n.LambdaDestination(processor), {
			prefix: 'originals/',
		});
		bucket.addEventNotification(s3.EventType.OBJECT_REMOVED, new s3n.LambdaDestination(processor), {
			prefix: 'originals/',
		});

		// ---- CloudFront ---------------------------------------------------------------------------------
		// CDK grants this distribution (and only this one) read access to the bucket. Which paths are actually
		// reachable is decided by the behaviours below; the default behaviour denies everything else.
		const origin = origins.S3BucketOrigin.withOriginAccessControl(bucket);

		const denyEverythingElse = new cloudfront.Function(this, 'DenyUnlistedPaths', {
			comment: 'Default route: nothing outside thumbs/, display/ and manifest.json is served',
			runtime: cloudfront.FunctionRuntime.JS_2_0,
			code: cloudfront.FunctionCode.fromInline(
				"function handler() { return { statusCode: 403, statusDescription: 'Forbidden' }; }",
			),
		});

		const cors = new cloudfront.ResponseHeadersPolicy(this, 'GalleryCors', {
			comment: 'Lets the website read the manifest cross-origin',
			corsBehavior: {
				accessControlAllowOrigins: props.allowedOrigins,
				accessControlAllowMethods: ['GET', 'HEAD'],
				accessControlAllowHeaders: ['*'],
				accessControlAllowCredentials: false,
				accessControlMaxAge: cdk.Duration.days(1),
				originOverride: true,
			},
		});

		const served: cloudfront.BehaviorOptions = {
			origin,
			viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
			allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
			cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
			responseHeadersPolicy: cors,
			compress: true,
		};

		const distribution = new cloudfront.Distribution(this, 'PhotoCdn', {
			comment: 'adrianbinkley.com gallery images',
			priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
			defaultBehavior: {
				...served,
				functionAssociations: [
					{ function: denyEverythingElse, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
				],
			},
			additionalBehaviors: {
				'thumbs/*': served,
				'display/*': served,
				'manifest.json': served,
			},
		});

		new cdk.CfnOutput(this, 'BucketName', { value: bucket.bucketName });
		new cdk.CfnOutput(this, 'ProcessorFunctionName', { value: processor.functionName });
		new cdk.CfnOutput(this, 'CdnDomain', { value: distribution.distributionDomainName });
		new cdk.CfnOutput(this, 'CdnDistributionId', { value: distribution.distributionId });
	}
}
