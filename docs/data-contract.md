# Decision Drift – Shared Data Contract (DRAFT)

Status: proposal for review. Both work streams (core services / UI) build against this contract.
Nothing here is implemented yet.

## 1. Core idea

A **Decision** is based on one or more **Assumptions**.
Each assumption points to a real Jira value (e.g. the due date of KAN-1) and states what we expect it to be.
When the real value no longer satisfies the expectation, the assumption is **broken**, the decision **drifts**,
and every decision that depends on it becomes **at risk**.

## 2. Entities

### Decision

| Field            | Type                                   | Notes                                              |
|------------------|----------------------------------------|----------------------------------------------------|
| id               | string (UUID)                          |                                                    |
| title            | string                                 | required                                           |
| description      | string                                 | optional                                           |
| ownerAccountId   | string                                 | Atlassian account ID of the creator                |
| status           | `VALID` \| `DRIFTED` \| `AT_RISK`      | computed by the drift engine, never set by the UI  |
| dependsOn        | string[]                               | IDs of upstream decisions                          |
| reviewIssueKey   | string \| null                         | Jira review task created on drift (prevents duplicates) |
| createdAt        | ISO 8601 string                        |                                                    |
| updatedAt        | ISO 8601 string                        |                                                    |

### Assumption

| Field             | Type                                  | Notes                                     |
|-------------------|---------------------------------------|-------------------------------------------|
| id                | string (UUID)                         |                                           |
| decisionId        | string                                | parent decision                           |
| description       | string                                | e.g. "Backend milestone is done by Jan 5" |
| source.product    | `jira`                                | Confluence later, if time allows          |
| source.issueKey   | string                                | e.g. `KAN-1`                              |
| source.field      | `duedate`                             | first version supports due date only      |
| operator          | `<=` \| `>=` \| `==` \| `!=`          | for dates `<=` means "on or before"       |
| expectedValue     | string                                | e.g. `2027-01-05`                         |
| lastObservedValue | string \| null                        | last value read from Jira                 |
| lastCheckedAt     | ISO 8601 string \| null               |                                           |
| status            | `HOLDING` \| `BROKEN`                 |                                           |

### DriftEvent (history)

| Field         | Type                                              | Notes                          |
|---------------|---------------------------------------------------|--------------------------------|
| id            | string (UUID)                                     |                                |
| decisionId    | string                                            |                                |
| assumptionId  | string \| null                                    | null for propagated risk       |
| type          | `DRIFT` \| `RISK_PROPAGATED` \| `RECOVERED`       |                                |
| expectedValue | string \| null                                    |                                |
| observedValue | string \| null                                    |                                |
| driftScore    | number (0–1)                                      | operator-aware, formula TBD    |
| trigger       | `JIRA_UPDATE` \| `SCHEDULED_SCAN` \| `MANUAL`     |                                |
| detectedAt    | ISO 8601 string                                   |                                |

## 3. Status rules

1. An assumption is `BROKEN` when `observedValue <operator> expectedValue` is false.
2. A decision with at least one broken assumption is `DRIFTED`.
3. Every decision reachable from a drifted decision through `dependsOn` (BFS) becomes `AT_RISK`.
4. Otherwise the decision is `VALID`.

## 4. Resolver contract (frontend → backend)

Every resolver returns `{ ok: true, data }` or `{ ok: false, error: { code, message } }`.

| Resolver              | Payload                                         | Returns                                  |
|-----------------------|-------------------------------------------------|------------------------------------------|
| `listDecisions`       | –                                               | Decision[]                               |
| `getDecision`         | `{ id }`                                        | Decision + assumptions + DriftEvent[]    |
| `createDecision`      | `{ title, description, dependsOn, assumptions }`| Decision                                 |
| `getDecisionsForIssue`| `{ issueKey }`                                  | Decision[] whose assumptions use this issue |
| `checkDecision`       | `{ id }`                                        | DriftEvent[] created by a manual check   |

The UI stream can start with mock data that follows these shapes.

## 5. Minimum demo flow

1. Create decision "Launch beta on Jan 10" with assumption `KAN-1 duedate <= 2027-01-05`.
2. Create decision "Start marketing campaign" with `dependsOn` = the first decision.
3. Change KAN-1 due date to 2027-01-12.
4. First decision becomes `DRIFTED`, second becomes `AT_RISK`, a Jira review task is created once.

## 6. Open questions

- TypeScript (team plan) vs. plain JavaScript (current bootstrap code)?
- Storage: Forge SQL (plan) – confirm availability on our site.
- Drift score formula (e.g. days of delay normalised to 0–1).
- Which other Jira fields do we support after `duedate`?