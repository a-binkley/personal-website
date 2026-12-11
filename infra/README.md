# Gallery infrastructure (AWS CDK)

Infrastructure for the `/gallery` feature on adrianbinkley.com. Everything deploys to **us-east-1**.
This package is standalone: it has its own `package.json` and does not affect the Angular app's dependencies.

## Stacks

| Stack | Purpose | Step in plan |
| --- | --- | --- |
| `GalleryBillingStack` | Monthly cost budget with email alerts at $5 actual and $10 forecasted | 1 |

More stacks (photo bucket, thumbnail Lambda, CloudFront) will be added in later steps.

## One-time setup

1. Install Node 20+ and the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html).
2. Configure credentials for the AWS account that hosts adrianbinkley.com (`aws configure sso` or `aws configure`), then confirm with `aws sts get-caller-identity`.
3. Install dependencies:
   ```sh
   cd infra
   npm ci
   ```
4. Bootstrap CDK in the account (once per account and region):
   ```sh
   npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
   ```

## Step 1: billing budget

Preview what will be created, then deploy. Replace the email with the address that should receive alerts.

```sh
npx cdk diff   -c notificationEmail=you@example.com
npx cdk deploy -c notificationEmail=you@example.com
```

Verify in the console under Billing and Cost Management, then Budgets: a budget named `personal-website-monthly-cost` should exist with two alerts.

- **Actual** alert: fires when month-to-date spend exceeds $5 (50% of the $10 budget amount).
- **Forecasted** alert: fires when projected month-end spend exceeds $10.

Notes:

- The budget is account-wide, so it also covers anything outside this project.
- Forecasted alerts need AWS to have enough usage history; on a young account they may not fire for a few weeks. The actual-spend alert works immediately.
- To change thresholds, edit `bin/infra.ts` and redeploy.

## Teardown

```sh
npx cdk destroy --all -c notificationEmail=you@example.com
```
