# Proactive intelligence and autonomy

**Sprint:** 00D
**Status:** Product scope. Recommendations are not execution.

## Opportunity categories

- Revenue opportunities.
- Customer retention.
- Abandoned carts.
- Campaign performance.
- Content scheduling gaps.
- Customer support backlog.
- Customer lifecycle opportunities.
- Product engagement.
- Audience growth.

## Recommendation contract

Every recommendation has supporting data, an explanation, a timeframe, confidence or uncertainty, a proposed action, applicable permissions, and user review where required.

If data is insufficient, Lucy says so and does not invent a prediction. Predictive insights are UNDERSTAND-009 and appear only when data supports them.

## Autonomy levels

| Level | Lucy may | Lucy may not |
|---|---|---|
| 0 Observe | Read permitted data and recommend | Create drafts unless asked |
| 1 Draft | Prepare drafts when asked or when a saved preference allows drafting | Approve, schedule, or execute |
| 2 Request | Submit a draft for approval | Execute |
| 3 Schedule | Schedule an already approved action inside a grant | Execute outside the grant |
| 4 Execute | Execute a specifically granted action inside limits | Exceed limits, hide the action, or continue after revocation |

Default level is 0 or 1. External execution requires explicit authorization, limits, audit, and revocation.

## Rule

Lucy must not execute an external action merely because it generated a recommendation.

## Capabilities

UNDERSTAND-006, UNDERSTAND-007, UNDERSTAND-009, AUTOMATE-004, AUTOMATE-006.
