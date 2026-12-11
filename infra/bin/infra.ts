#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';

import { PhotoStack } from '../lib/photo-stack';

const app = new cdk.App();

// Everything for this project lives in us-east-1.
const env: cdk.Environment = {
	account: process.env.CDK_DEFAULT_ACCOUNT,
	region: 'us-east-1',
};

// Origins allowed to read the manifest from the CDN. Add `http://localhost:4200` for local development:
//   npx cdk deploy -c allowedOrigins=https://adrianbinkley.com,https://www.adrianbinkley.com,http://localhost:4200
const allowedOrigins = String(
	app.node.tryGetContext('allowedOrigins') ?? 'https://adrianbinkley.com,https://www.adrianbinkley.com',
)
	.split(',')
	.map((origin) => origin.trim())
	.filter(Boolean);

new PhotoStack(app, 'GalleryPhotoStack', { env, allowedOrigins });
