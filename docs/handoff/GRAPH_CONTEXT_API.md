# Decision Drift — Graph context API

Optional, user-scoped resolver: `getDecisionContext({ id, issueKey? })`.
Use the decision UUID from `listDecisions`. Omit issueKey to select its first Jira assumption, or supply a key from that decision's own assumptions. Existing five resolvers are unchanged.

```js
const response = await invoke('getDecisionContext', { id: decision.id });
```

Success envelope: `{ ok: true, data: { status: 'AVAILABLE', source: 'TEAMWORK_GRAPH', issueKey, dueDate, relatedIssueKeys, hasMore, fetchedAt } }`.
An unavailable Graph lookup returns `{ ok: true, data: { status: 'UNAVAILABLE', reason } }`; access/service failures can instead return the ordinary `{ ok: false, error: { code, message } }` envelope. Never interpret unavailable data as zero relationships. An empty successful list means no visible relations in the returned page. The first page is capped at 25 relations, filtered to the current Jira site. This is on-demand evidence, not a persisted context snapshot, relation direction classification or an input to health scoring. The old demo diagnostic flag is not used by the active product resolver.

Graph scope: `read:graph:issue:jira`. The trusted backend context supplies the cloud ID; the service authorizes the decision; both Jira and Graph are read as the invoking user. Graph access failures do not change stored decision state. The service authorizes the shared project graph (all monitored Jira sources), including non-creators with current access. See RELEASE_FINALIZATION.md for limitations and live gates.
