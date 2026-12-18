# Judge Guide

This guide follows the same scenario as the demo video and takes about 15 minutes: a Jira date moves, a decision drifts, and the decisions that depend on it become at risk.

## Before you start

- You need a Jira Cloud site where you are a **site admin**.
- Rovo and Confluence are optional. Steps 6 and 7 use them.

## 1. Install the app

1. Open the **installation link** provided in the Devpost submission and click **Get app**.
2. Select your site. Jira is required. If your site has Confluence, keep **Confluence** selected to use the macro.
3. Review the permissions and click **Install**.
4. In Jira, open **Apps > Decision Drift**. If Jira asks you to allow access, review the request and allow it.

**Expected result:** an empty page with the message **No decisions yet**.

## 2. Create three Jira tasks

Create a Jira project for the test, for example a team-managed Kanban project. Then create these tasks:

| Summary | Due date |
| --- | --- |
| Backend Delivery | Jan 5, 2027 |
| Marketing Preparation | Jan 10, 2027 |
| Rollout Readiness | Jan 15, 2027 |

Add a subtask named `API integration tests` to **Backend Delivery**. Note the key of each task, for example `DD-1`.

## 3. Create three linked decisions

Open **Apps > Decision Drift** and click **Create decision** for each row, in this order. Keep **Issue due date must be** set to **on or before**.

| Decision | Assumption | Jira issue key | Expected date | Depends on |
| --- | --- | --- | --- | --- |
| Product Launch | Backend delivery on time | Key of Backend Delivery | Jan 5, 2027 | Leave empty |
| Marketing Campaign | Marketing preparation on time | Key of Marketing Preparation | Jan 10, 2027 | Product Launch |
| Customer Rollout | Rollout readiness on time | Key of Rollout Readiness | Jan 15, 2027 | Marketing Campaign |

Tick the sharing checkbox at the bottom of the form before you click **Create**. Decisions cannot be edited later, so check the values first.

**Expected result:** all three decisions are `VALID` with health 100 / 100.

## 4. Make the decision drift

1. Open **Backend Delivery** in Jira and change the due date to **Jan 12, 2027**.
2. Wait about two minutes.
3. Refresh the Decision Drift page.

**Expected result:**

| Decision | Status | Health |
| --- | --- | --- |
| Product Launch | `DRIFTED` | 50 / 100 |
| Marketing Campaign | `AT_RISK` | 100 / 100 |
| Customer Rollout | `AT_RISK` | 100 / 100 |

If the statuses have not changed, click **Check now**.

The last two decisions keep a health of 100 because their own assumptions still hold. Their status shows the risk coming from Product Launch.

## 5. See the reason

1. Click **Details** next to **Product Launch**. You can see the broken assumption, the history and the link to the **review task** created in Jira.
2. **Teamwork Graph context** shows the subtask of Backend Delivery.
3. Click **Details** next to **Customer Rollout**. **Upstream risk** shows where the risk comes from.
4. Open **Backend Delivery** in Jira and find the **Related Decisions** panel. It lists the decisions that rely on this issue.

## 6. Ask Rovo (if your site has Rovo)

Open Rovo chat, select the **Decision Drift Auditor** agent and ask:

- `List my decisions at risk`
- `Explain the decision "Marketing Campaign"`

The agent answers from the stored results and does not change anything.

## 7. View it in Confluence (if the app is connected to Confluence)

Edit a page, type `/Decision Drift Health`, insert the macro and publish the page. It shows the same stored results.

## 8. Recover

1. Change the due date of **Backend Delivery** back to **Jan 5, 2027**.
2. Wait about two minutes and refresh the Decision Drift page, or click **Check now**.

**Expected result:** all three decisions are `VALID` again, and the history of Product Launch shows **Recovered**. The review task stays open so that the team can close it after the review.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The task has no **Due date** field | Create the task first, then set the date in its **Details** section, or use another project |
| A decision is `UNKNOWN` | Set a due date on the Jira issue, then click **Check now** |
| The status did not change | Wait two minutes, refresh, then click **Check now** |
| Teamwork Graph context is unavailable or empty | Wait a few minutes and open **Details** again. It does not affect the decision status |
| No review task was created | The decision's author needs permission to create issues in the project. Tasks are also not created for issues with a security level. The drift result is still correct |
| A colleague cannot see the decisions | They need access to every Jira issue monitored in the project |
