import assert from 'node:assert/strict';
import { test } from 'node:test';

import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import * as lambda from 'aws-cdk-lib/aws-lambda';

import { PhotoStack } from '../lib/photo-stack';

const app = new cdk.App();
const stack = new PhotoStack(app, 'TestStack', {
	allowedOrigins: ['https://example.com'],
	code: lambda.Code.fromInline('exports.handler = async () => {};'),
});
const template = Template.fromStack(stack);

type Statement = { Action: string | string[]; Effect: string; Resource: unknown; Principal?: unknown };

const statements = (): Statement[] =>
	Object.values(template.findResources('AWS::IAM::Policy')).flatMap(
		(policy) => (policy as { Properties: { PolicyDocument: { Statement: Statement[] } } }).Properties.PolicyDocument.Statement,
	);

test('bucket is private, encrypted, TLS-only and retained', () => {
	template.hasResourceProperties('AWS::S3::Bucket', {
		PublicAccessBlockConfiguration: {
			BlockPublicAcls: true,
			BlockPublicPolicy: true,
			IgnorePublicAcls: true,
			RestrictPublicBuckets: true,
		},
		BucketEncryption: Match.objectLike({}),
	});
	template.hasResource('AWS::S3::Bucket', { DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain' });
	template.hasResourceProperties('AWS::S3::BucketPolicy', {
		PolicyDocument: {
			Statement: Match.arrayWith([
				Match.objectLike({ Effect: 'Deny', Condition: { Bool: { 'aws:SecureTransport': 'false' } } }),
			]),
		},
	});
});

test('no bucket policy statement grants access to everyone', () => {
	for (const resource of Object.values(template.findResources('AWS::S3::BucketPolicy'))) {
		const doc = (resource as { Properties: { PolicyDocument: { Statement: Statement[] } } }).Properties.PolicyDocument;
		for (const statement of doc.Statement.filter((s) => s.Effect === 'Allow')) {
			assert.notDeepEqual(statement.Principal, '*');
			assert.notDeepEqual(statement.Principal, { AWS: '*' });
		}
	}
});

test('CloudFront serves only thumbs, display and the manifest; everything else is denied', () => {
	const [dist] = Object.values(template.findResources('AWS::CloudFront::Distribution')) as {
		Properties: { DistributionConfig: { CacheBehaviors: { PathPattern: string }[]; DefaultCacheBehavior: Record<string, unknown> } };
	}[];
	const config = dist.Properties.DistributionConfig;
	assert.deepEqual(config.CacheBehaviors.map((b) => b.PathPattern).sort(), ['display/*', 'manifest.json', 'thumbs/*']);
	assert.ok(JSON.stringify(config.DefaultCacheBehavior).includes('FunctionAssociations'), 'default route must be guarded');
	template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
});

test('processor runs on arm64 with generous memory and a trigger limited to originals/', () => {
	template.hasResourceProperties('AWS::Lambda::Function', {
		Architectures: ['arm64'],
		MemorySize: 2048,
		Runtime: 'nodejs22.x',
	});
	template.hasResourceProperties('Custom::S3BucketNotifications', {
		NotificationConfiguration: {
			LambdaFunctionConfigurations: Match.arrayWith([
				Match.objectLike({
					Filter: { Key: { FilterRules: [{ Name: 'prefix', Value: 'originals/' }] } },
				}),
			]),
		},
	});
});

test('processor can never write to or delete originals', () => {
	const originals = (s: Statement): boolean => JSON.stringify(s.Resource).includes('originals/');
	const actions = (s: Statement): string[] => (Array.isArray(s.Action) ? s.Action : [s.Action]);
	for (const statement of statements().filter(originals)) {
		assert.deepEqual(actions(statement), ['s3:GetObject']);
	}
});
