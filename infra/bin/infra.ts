#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';

import { BillingStack } from '../lib/billing-stack';

const app = new cdk.App();

// Everything for this project lives in us-east-1.
const env: cdk.Environment = {
	account: process.env.CDK_DEFAULT_ACCOUNT,
	region: 'us-east-1',
};

// Supplied at deploy time so no personal address is committed to the repo:
//   npx cdk deploy -c notificationEmail=you@example.com
const notificationEmail = app.node.tryGetContext('notificationEmail') as string | undefined;
if (!notificationEmail) {
	throw new Error('Missing context: pass -c notificationEmail=you@example.com');
}

new BillingStack(app, 'GalleryBillingStack', {
	env,
	notificationEmail,
	actualLimitUsd: 5,
	forecastedLimitUsd: 10,
});
