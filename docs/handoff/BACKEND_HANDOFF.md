> Historical development baseline: superseded for the project-shared candidate by [RELEASE_FINALIZATION.md](RELEASE_FINALIZATION.md). Do not use the old demo instructions or validation claims as evidence of the new runtime.

# Decision Drift — backend integration handoff

Status: development integration candidate, not production approval. This branch follows the core foundation PR (#4), then the live Jira/SQL checkpoint a3702ce. Merge the dependency PR first. Review the diff against main after that merge; do not merge this branch as a finished release without the gates below.

The backend evaluates Jira due-date assumptions, direct drift, weighted health and downstream dependency risks. Forge SQL stores owner-specific decision workspaces and transition history. The KAN-1 demo monitor handles Jira updates from one explicitly configured actor and creates an episode-reserved review task. Two read-only Rovo actions explain stored evidence. Both existing Jira modules now use the same product resolver; existing Jira JSX files are unchanged. A new Confluence macro has a separate read-only resolver. The probe source remains for development history but is no longer an active manifest handler. Graph query code is retained as experimental, disconnected from the active app; its two unused scopes are removed.

See API_CONTRACT, TEST_GUIDE, DEPLOYMENT, DEMO_SCENARIO, VALIDATION_REPORT and KNOWN_LIMITATIONS in this directory. The shared contract PR remains a team decision; this branch does not silently overwrite it. The owner-specific aggregate is an explicitly bounded MVP, not the six-table shared workspace originally proposed. Do not represent the team-sharing feature as complete.
