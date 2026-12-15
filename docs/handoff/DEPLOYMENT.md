> Historical development baseline: superseded for the project-shared candidate by [RELEASE_FINALIZATION.md](RELEASE_FINALIZATION.md). Do not use the old demo instructions or validation claims as evidence of the new runtime.

# Development deployment

Use the repository's isolated PowerShell runtime. From the root run `. .\scripts\activate-runtime.ps1`, then `Set-Location app`. Run `npm.cmd ci`, `npm.cmd run typecheck:core`, `npm.cmd run build:core`, `npm.cmd run test:all`. Generated JS is intentionally ignored; rebuilding before every deploy is required. Never add credentials or environment variable values to git. Do not run `npm audit fix --force`.

Only deploy to your own development environment. Current candidate is tested first on `rovo-dev` (the existing demo site). Jira is the required app, Confluence optional. This compatibility choice governs installation lifecycle; it is not a new paid subscription. Existing environment/site records are isolated. Do not assume Confluence shares Forge SQL until its live macro returns the known Jira records.

```
forge.cmd deploy --environment rovo-dev --approve MAJOR_VERSION_RULE
forge.cmd install list --environment rovo-dev
forge.cmd install --upgrade --environment rovo-dev --site one-atlas-mnhx.atlassian.net --product jira
forge.cmd install --environment rovo-dev --site one-atlas-mnhx.atlassian.net --product confluence
```

Upgrade Jira only if outdated. Connect Confluence to this exact installation; do not create a second app or environment. Decline unexpected permissions or paid subscriptions. The graph scopes are removed. Confluence macro does not request Confluence REST access. Monitor stays disabled in rovo-dev unless intentionally configured; the existing backend-dev is not modified by these deployment commands. Do not deploy to production or the teammate's environment. Before release, validate fresh installation and combined UI using the approved shared contract.
