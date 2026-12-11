import * as cdk from 'aws-cdk-lib';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import { Construct } from 'constructs';

export interface BillingStackProps extends cdk.StackProps {
	/** Address that receives budget alerts. */
	notificationEmail: string;
	/** Alert when ACTUAL spend this month reaches this many USD. */
	actualLimitUsd: number;
	/** Alert when FORECASTED spend this month is projected to reach this many USD. */
	forecastedLimitUsd: number;
}

/**
 * Account-wide monthly cost budget with two email alerts:
 *  - actual spend at `actualLimitUsd`
 *  - forecasted spend at `forecastedLimitUsd`
 *
 * One budget covers the whole account, so it also catches anything unrelated
 * to the gallery. The budget amount is the forecast limit; the actual-spend
 * alert is expressed as a percentage of it.
 */
export class BillingStack extends cdk.Stack {
	constructor(scope: Construct, id: string, props: BillingStackProps) {
		super(scope, id, props);

		const { notificationEmail, actualLimitUsd, forecastedLimitUsd } = props;
		const actualThresholdPct = (actualLimitUsd / forecastedLimitUsd) * 100;

		const subscribers: budgets.CfnBudget.SubscriberProperty[] = [
			{ subscriptionType: 'EMAIL', address: notificationEmail },
		];

		new budgets.CfnBudget(this, 'MonthlyCostBudget', {
			budget: {
				budgetName: 'personal-website-monthly-cost',
				budgetType: 'COST',
				timeUnit: 'MONTHLY',
				budgetLimit: { amount: forecastedLimitUsd, unit: 'USD' },
			},
			notificationsWithSubscribers: [
				{
					notification: {
						notificationType: 'ACTUAL',
						comparisonOperator: 'GREATER_THAN',
						thresholdType: 'PERCENTAGE',
						threshold: actualThresholdPct,
					},
					subscribers,
				},
				{
					notification: {
						notificationType: 'FORECASTED',
						comparisonOperator: 'GREATER_THAN',
						thresholdType: 'PERCENTAGE',
						threshold: 100,
					},
					subscribers,
				},
			],
		});
	}
}
