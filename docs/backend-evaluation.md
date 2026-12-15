# Backend Evaluation Foundation

Internal, read-only evaluation layer. This package does not change the shared data contract, Forge manifest, resolver names, frontend files, dependencies, or persisted schema.

## Runtime boundary

`createDueDateReader` takes a trusted Jira transport. It returns explicit outcomes for missing dates, invalid responses, authorization failure, missing issues, rate limits and upstream failure. `evaluateBatch` validates inputs before I/O, deduplicates issue references, bounds reads to 25 distinct references per batch, computes direct health and calls the existing dependency engine. It does not create review tasks or persist data. A failed observation is unknown, never a fresh valid or broken measurement. Durable incident state and recovery policy must be defined in the approved contract and persistence layer; a snapshot alone must not close incidents during an outage.

## Next integration

- Add `@forge/api` and `read:jira-work` to the application in a coordinated manifest change. Use a trusted, server-owned transport: `api.asApp().requestJira(route\`/rest/api/3/issue/${issueRef}?fields=duedate\`)` for authorized background jobs. For interactive requests use `asUser()` or explicit user authorization before returning protected issue data. Do not expose the app-privileged reader as an unrestricted resolver.
- Verify KAN-1 in a dedicated development environment, not the shared UI developer environment. Check real authorization failures, due-date changes and rate limiting. No production deploy during the spike.
- Enable Forge SQL via `modules.sql` (key `main`, engine `mysql`) and the official `@forge/sql` SDK in a coordinated manifest update; this requires an installation upgrade. Confirm provisioning and migration behavior before freezing the six-table schema.
- Keep the original six logical tables: decisions, assumptions, measurements, decision_links, issue_index, drift_events. Map them to the accepted shared contract and verify installation isolation and cross-product storage before relying on Confluence access. Implement explicit authorization and parameterized SQL, and durable review task idempotency with reconciliation before retrying uncertain creates.
- The read-only batch limit is a local safety default, not a platform quota. Partition larger jobs and handle rate limits through controlled scheduling.

References: https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestjira/ ; https://developer.atlassian.com/platform/forge/manifest-reference/modules/sql/ ; https://developer.atlassian.com/platform/forge/storage-reference/sql-api-schema/

## Local validation

`npm run typecheck:core` and `node --test tests/core/*.test.mjs` (Node 24). No network, Forge credentials, or live data required. Tests use injected Jira-shaped response objects. Live Forge deployment and database availability are not verified by these tests.
