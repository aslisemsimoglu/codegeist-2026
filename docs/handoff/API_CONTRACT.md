# Resolver API — project-shared integration candidate

Use `invoke(name, payload)` from `@forge/bridge` on either Jira surface. Responses are `{ok:true,data}` or `{ok:false,error:{code,message}}`; handle errors without substituting mock data. The legacy `getText` returns a string only for scaffold compatibility. The Confluence macro uses `listDecisionCards` with a separate read-only resolver.

| Name | Payload | Data |
|---|---|---|
| listDecisions | omitted | Decision[] (includes assumptions) |
| getDecision | {id} | Decision with assumptions and driftEvents |
| getDecisionsForIssue | {issueKey} | Decision[] directly referencing an accessible issue |
| createDecision | see example | server-created Decision |
| checkDecision | {id} | new DriftEvent[] for the entire authorized project graph |

```js
const first = await invoke('createDecision', {
  title: 'Launch beta on Jan 10', description: 'Release milestone', dependsOn: [],
  shareWithProject: true, // only after explicit user confirmation
  assumptions: [{description:'Backend due by Jan 5',source:{product:'jira',issueKey:'KAN-1',field:'duedate'},operator:'<=',expectedValue:'2027-01-05',toleranceDays:14,weight:1}]
});
```

Create the downstream decision with `dependsOn:[first.data.id]` (only on success) and its own assumption due by 2027-01-20. Do not create repeatedly on render. The server derives owner, IDs, timestamps, stable Jira issue ID, state and health. No identity field in client input is trusted. Read endpoints reauthorize Jira sources. Fields: `id,title,description,ownerAccountId,status,healthScore,dependsOn,reviewIssueKey,confluencePageId,contextSnapshot,riskSources,createdAt,updatedAt,assumptions`. Status: VALID / DRIFTED / AT_RISK / UNKNOWN. Null health means unknown; a downstream decision can have 100 direct health but be AT_RISK. Assumptions include source.issueId, status HOLDING/BROKEN/UNKNOWN, baselineValue, baselineAt, toleranceDays, weight, lastObservedValue, lastCheckedAt, driftScore. Event types DRIFT/RISK_PROPAGATED/RECOVERED, trigger MANUAL/JIRA_UPDATE/SCHEDULED_SCAN; propagated root in propagatedFromDecisionId; driftScore may be null. `reviewIssueKey` is projected for a directly drifted decision with a CREATED review ledger entry when the Jira task remains accessible. Do not assume every drift creates a task. `confluencePageId` and `contextSnapshot` remain null. After check, re-read decisions and history. On CONFLICT or WRITE_UNCERTAIN reload, do not blindly retry creation. Read-only macro renders the viewer's authorized project records; it does not run evaluations. See RELEASE_FINALIZATION.md for required explicit sharing confirmation, project boundaries, and remaining release gates. New decisions include projectId and visibility. Legacy owner-only data is not migrated.
