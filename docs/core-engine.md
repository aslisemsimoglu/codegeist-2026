# Core engine foundation

This package implements pure, platform-independent evaluation functions. It does not change the current Forge UI, resolver names, manifest, or shared data contract proposal. The public API and persistence mapping will follow the reviewed contract.

## Rules

- Jira due dates use calendar dates (`YYYY-MM-DD`), evaluated at UTC midnight; no local time conversion.
- `<=` penalizes only late dates; `>=` penalizes only early dates; `==` uses absolute distance. `!=` uses a binary violation score and has no meaningful violation distance.
- A failed comparison immediately means `BROKEN`. Tolerance is a positive normalization scale, not an allowed delay. Drift score is capped at one.
- Missing or invalid observations are `UNKNOWN`. Invalid rules are rejected. The caller must map failed Jira reads to unknown observations, not successful measurements.
- Health is the weighted mean of known assumption health values, on a 0–100 scale. If any required measurement is unknown, or there are no assumptions, health is null. This conservative policy is provisional pending contract review.
- `dependsOn` lists upstream IDs. Reverse adjacency and BFS identify downstream risks and all directly drifted root causes. A visited set prevents infinite traversal. A complete reassessment clears obsolete risk on recovery. Direct drift takes precedence over propagated risk, then unknown, then valid. An upstream unknown does not itself propagate risk in this initial model.
- Health represents direct assumptions, not inherited risk. An at-risk decision can have healthy direct assumptions; the UI should display both signals distinctly.

## Verification

From `app/`, run `npm run typecheck:core` and `npm run test:core`. Tests use the built-in Node.js test runner with Node 24's native type stripping. The date-based demo is an in-memory test, not a live Jira integration.

## Remaining work

Typed resolver DTOs, authorization, Jira REST reads, SQL migrations and measurement history, event triggers, durable review-task idempotency, and integration tests. No external AI service or background jobs are enabled by this package. Forge SQL and Teamwork Graph availability must still be confirmed on the shared development site.
