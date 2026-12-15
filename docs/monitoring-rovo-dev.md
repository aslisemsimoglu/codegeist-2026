# Development monitoring and read-only Rovo auditor

DEV ONLY. Explicit configured account (`DD_MONITOR_ACTOR`), exact synthetic KAN-1 workspace, updates by that account only. The existing actor-isolated storage remains provisional. No scheduled polling, no production rollout. The user can disable event processing by unsetting the environment variable and redeploying. No external LLM API.

The event handler uses offline Jira user impersonation, rechecks live Jira permissions, and invokes the decision service with `JIRA_UPDATE`. The review ledger reserves the active episode before posting a generic demo review task. A failed or uncertain response is not retried automatically; reconcile in Jira by the `dd-review-<episode UUID>` label before any manual intervention. A reservation can remain stranded on interruption; this is an intentional at-most-one-attempt tradeoff, not exactly-once delivery. The review task key remains in the ledger, not the final contract's `reviewIssueKey`. Recovery leaves the historical task untouched. No automatic closure.

Rovo actions only list and explain stored, authorized decisions. User identity comes from Forge invocation context. No writes from Rovo; no assumption extraction yet. Rovo availability and live action invocation require site testing. The probe must remain read-only for the configured actor after initial demo seed, to distinguish event-driven changes from page-triggered changes. The final shared model, resolver integration, Confluence and Teamwork Graph are still open.

The Teamwork Graph echo only checks endpoint connectivity; no context snapshot or graph data is fetched.
