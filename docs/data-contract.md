# Decision Drift – Shared Data Contract

Status: describes the code on `main` as of 2026-12-16. If the code and this file disagree, fix one of them in the same PR.
More detail: [handoff/RELEASE_FINALIZATION.md](handoff/RELEASE_FINALIZATION.md).

## 1. Core idea

A **Decision** is based on one or more **Assumptions**.
Each assumption points to a real Jira value (e.g. the due date of KAN-1) and states what we expect it to be.
When the real value no longer satisfies the expectation, the assumption is **broken**, the decision **drifts**,
and every decision that depends on it becomes **at risk**.

Decisions are stored per Jira project and shared with the users who can read every Jira issue monitored in that project.

## 2. Entities

### Decision

| Field            | Type                                              | Notes                                                        |
|------------------|---------------------------------------------------|--------------------------------------------------------------|
| id               | string (UUID)                                     | set by the server                                            |
| title            | string                                            | required, max 200 characters                                 |
| description      | string                                            | optional, max 2000 characters                                |
| ownerAccountId   | string                                            | the creator, set by the server                               |
| projectId        | string                                            | Jira project ID, read from Jira by the server                |
| visibility       | `PROJECT`                                         | set by the server                                            |
| status           | `VALID` \| `DRIFTED` \| `AT_RISK` \| `UNKNOWN`    | computed by the drift engine, never set by the UI            |
| healthScore      | number (0–100) \| null                            | own assumptions only; null when a value is unknown           |
| dependsOn        | string[]                                          | IDs of upstream decisions in the same Jira project           |
| riskSources      | string[]                                          | IDs of the drifted decisions that put this one at risk       |
| reviewIssueKey   | string \| null                                    | review task of the current drift, if the user can open it    |
| reviewEpisodeId  | string \| null                                    | internal; prevents duplicate review tasks                    |
| confluencePageId | string \| null                                    | reserved, always null for now                                |
| contextSnapshot  | object \| null                                    | reserved, always null for now                                |
| assumptions      | Assumption[]                                      | 1 to 10 per decision                                         |
| createdAt        | ISO 8601 string                                   |                                                              |
| updatedAt        | ISO 8601 string                                   | time of the last evaluation                                  |

### Assumption

| Field             | Type                                  | Notes                                                |
|-------------------|---------------------------------------|------------------------------------------------------|
| id                | string (UUID)                         | set by the server                                    |
| decisionId        | string                                | parent decision                                      |
| description       | string                                | max 500 characters                                   |
| source.product    | `jira`                                |                                                      |
| source.field      | `duedate`                             | only due dates are supported for now                 |
| source.issueKey   | string                                | e.g. `KAN-1`                                         |
| source.issueId    | string                                | stable Jira ID, set by the server                    |
| operator          | `<=` \| `>=` \| `==` \| `!=`          | for dates `<=` means "on or before"                  |
| expectedValue     | string (`YYYY-MM-DD`)                 |                                                      |
| toleranceDays     | number                                | days until the drift score reaches 1; default 14     |
| weight            | number                                | importance in the health score; default 1            |
| baselineValue     | string \| null                        | Jira value when the decision was created             |
| baselineAt        | ISO 8601 string                       |                                                      |
| lastObservedValue | string \| null                        | last value read from Jira                            |
| lastCheckedAt     | ISO 8601 string \| null               |                                                      |
| status            | `HOLDING` \| `BROKEN` \| `UNKNOWN`    | `UNKNOWN` when the issue has no due date             |
| driftScore        | number (0–1) \| null                  | null when the status is `UNKNOWN`                    |

### DriftEvent (history)

| Field                    | Type                                          | Notes                                    |
|--------------------------|-----------------------------------------------|------------------------------------------|
| id                       | string (UUID)                                 |                                          |
| decisionId               | string                                        |                                          |
| assumptionId             | string \| null                                | null for propagated events               |
| type                     | `DRIFT` \| `RISK_PROPAGATED` \| `RECOVERED`   |                                          |
| expectedValue            | string \| null                                | null for propagated events               |
| observedValue            | string \| null                                | null for propagated events               |
| driftScore               | number (0–1) \| null                          | null for propagated events               |
| propagatedFromDecisionId | string \| null                                | the drifted decision that caused it      |
| trigger                  | `MANUAL` \| `JIRA_UPDATE` \| `SCHEDULED_SCAN` |                                          |
| detectedAt               | ISO 8601 string                               |                                          |

## 3. Status rules

Assumptions:

1. No due date in Jira: `UNKNOWN`.
2. `observedValue <operator> expectedValue` is false: `BROKEN`. Otherwise: `HOLDING`.

Decisions, first match wins:

1. At least one assumption is `BROKEN`: `DRIFTED`. It stays `DRIFTED` even when an upstream decision also drifts.
2. A decision it depends on, directly or through a chain, is `DRIFTED`: `AT_RISK` (BFS over `dependsOn`).
3. At least one assumption is `UNKNOWN`: `UNKNOWN`.
4. Otherwise: `VALID`.

## 4. Scoring

- `driftScore = min(1, violationDays / toleranceDays)`. For `!=` it is 1 when broken and 0 when holding.
- `healthScore = 100 * (1 - weighted average of the assumption drift scores)`.
- `healthScore` ignores upstream risk, so a decision can be `AT_RISK` with a health score of 100.

Example: expected `<= 2027-01-05`, observed `2027-01-12`, tolerance 14 days.
The violation is 7 days, so the drift score is 0.5 and the health score is 50.

## 5. Resolver contract (frontend → backend)

Every resolver returns `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.

| Resolver               | Payload                                                            | Returns                                          |
|------------------------|--------------------------------------------------------------------|--------------------------------------------------|
| `listDecisions`        | –                                                                  | Decision[] from every project the user can read  |
| `getDecision`          | `{ id }`                                                           | Decision + `driftEvents` (oldest first)          |
| `createDecision`       | `{ title, description, dependsOn, assumptions, shareWithProject }` | Decision                                         |
| `getDecisionsForIssue` | `{ issueKey }`                                                     | Decision[] whose assumptions use this issue      |
| `checkDecision`        | `{ id }`                                                           | new DriftEvent[]; re-evaluates the whole project |
| `getDecisionContext`   | `{ id, issueKey? }`                                                | related Jira issues from Teamwork Graph          |

Read resolvers return the last stored evaluation. Only `createDecision`, `checkDecision` and the monitor evaluate.

`createDecision` rules:

- `shareWithProject` must be `true`, and only after the user gives explicit consent in the form.
- All assumptions and dependencies must belong to the same Jira project.
- Assumptions contain only `description`, `source` (`product`, `issueKey`, `field`), `operator`, `expectedValue`
  and, optionally, `toleranceDays` and `weight`. The server sets every other field.

`getDecisionContext` returns `status: AVAILABLE` with `issueKey`, `dueDate`, `relatedIssueKeys`, `hasMore` and `fetchedAt`,
or `status: UNAVAILABLE` with a `reason`. "Unavailable" does not mean "no related issues".

Error codes: `INVALID_INPUT`, `SHARING_CONFIRMATION_REQUIRED`, `NOT_FOUND`, `UNAUTHORIZED`, `SOURCE_INACCESSIBLE`,
`SOURCE_UNAVAILABLE`, `LIMIT`, `CONFLICT`, `WRITE_UNCERTAIN`, `INTERNAL_ERROR`.
After `CONFLICT` or `WRITE_UNCERTAIN`, reload before trying again.

## 6. Monitoring and review tasks

- A Jira issue update re-evaluates the project if a decision uses that issue.
- An hourly scan evaluates the five projects that have waited longest.
- Each drift of a decision creates at most one Jira review task, using the creator's Jira permissions.
- A new drift after a recovery creates a new task. Recovery does not close existing tasks.

## 7. Limits

Per project: 30 decisions, 50 assumptions, 25 monitored issues, 500 history events, 300 KB of stored data.

## 8. Minimum demo flow

1. Create decision "Launch beta on Jan 10" with assumption `KAN-1 duedate <= 2027-01-05`.
2. Create decision "Start marketing campaign" with assumption `KAN-1 duedate <= 2027-01-20` and `dependsOn` = the first decision.
3. Change the KAN-1 due date to 2027-01-12 and wait for the monitor.
4. The first decision becomes `DRIFTED` (health 50), the second `AT_RISK` (health 100), and one review task is created.
5. Change the date back to 2027-01-05. Both decisions become `VALID` again.

## 9. Open points and known limits

- Decisions cannot be edited or deleted yet.
- `duedate` is the only supported Jira field.
- A user who cannot read one monitored issue sees none of that project's decisions.
- If a monitored issue is deleted, restricted or moved to another project, the project's decisions may not load or update.
- Review tasks are not created for issues with a security level, or when the creator cannot create tasks.
- If the result of creating a review task is uncertain, the app does not retry, to avoid duplicates.
- Decisions from the old private storage are kept but not imported.