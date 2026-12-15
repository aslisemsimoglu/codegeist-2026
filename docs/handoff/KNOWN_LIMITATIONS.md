> Historical development baseline: superseded for the project-shared candidate by [RELEASE_FINALIZATION.md](RELEASE_FINALIZATION.md). Do not use the old demo instructions or validation claims as evidence of the new runtime.

# Known limitations and release gates

- Owner-isolated provisional SQL aggregate (30 decisions, 50 assumptions, 25 issue references, 500 history events, 300 KB). No shared workspace ACL or approved six-table migration yet. No migration of existing records required for this development candidate. Collaboration semantics must be agreed before claiming team sharing; do not weaken authorization to make a demo work.
- Only Jira due-date sources. Confluence macro reads stored decisions; no page linking, create/edit macro configuration, or context snapshots. Its visibility is viewer-specific. Cross-app SQL and Jira access must be tested live.
- Monitor limited to configured actor, exact synthetic KAN-1 graph, event updates. No general scheduler. Review ledger prevents repeated POST for a reserved episode; uncertain outcomes need reconciliation. Recovery does not close Jira review tickets. No general retry idempotency for createDecision.
- Rovo has two read-only actions. No general task-creation or assumption-extraction agent actions. No paid external LLM.
- Graph is optional/deferred: active app call disabled; prior experiments remain unreferenced. Remove or repair before enabling. Do not imply bonus eligibility based on Query Builder alone.
- Fifteen npm findings (7 moderate, 8 high) previously reported; latest audit and exploitability review pending. Existing module-type warnings do not prove a runtime failure. No independent full security audit performed.
- Final data contract, frontend branch merge, fresh install, team authorization, CI/build automation, release packaging, public demo and submission remain gates. This branch is a development handoff, not a production release. No user identifiers, secrets or environment variable values should be committed.
