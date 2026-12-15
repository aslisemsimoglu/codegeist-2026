// User-scoped Graph evidence. It does not change decision status or persist data.
export const GRAPH_OPERATION = 'DecisionDrift_GetMilestoneContext';
export const GRAPH_QUERY = `query DecisionDrift_GetMilestoneContext($id: ID!) {
  objects(ids: [$id]) { id data { __typename ... on JiraWorkItem { id issueId key dueAt } } }
  jiraWorkItemHierarchy(id: $id, first: 25) {
    edges { node { ... on JiraWorkItem { id key } } }
    pageInfo { hasNextPage }
  }
}`;
const validKey = x => typeof x === 'string' && /^[A-Z][A-Z0-9_]*-\d+$/.test(x);
const unavailable = (reason) => ({status:'UNAVAILABLE',reason});
export function createDecisionGraphContext({service,readIssue,queryGraph,sharedAccess=false}) {
  return async function getDecisionContext(actor, payload, context) {
    // Never accept a cloudId, actor, arbitrary ARI or Graph query from payload.
    if (typeof payload?.id !== 'string' || !payload.id || payload.id.length > 128)
      return unavailable('INVALID_DECISION_ID');
    const decision = await service.getDecision(actor,payload.id);
    if (!sharedAccess && decision.ownerAccountId !== actor) return unavailable('OWNER_MISMATCH');
    const sources = decision.assumptions?.map(a=>a.source).filter(s=>s?.product==='jira') ?? [];
    const source = payload.issueKey == null ? sources[0] : sources.find(s=>s.issueKey===payload.issueKey);
    if (!source || !/^\d+$/.test(String(source.issueId))) return unavailable('SOURCE_NOT_FOUND');
    const cloudId = context?.cloudId;
    if (typeof cloudId!=='string' || !/^[A-Za-z0-9-]+$/.test(cloudId)) return unavailable('CONTEXT_UNAVAILABLE');
    try {
      const issue = await readIssue(String(source.issueId));
      if (!issue || String(issue.id)!==String(source.issueId) || !validKey(issue.key)) return unavailable('SOURCE_INACCESSIBLE');
      const ari = `ari:cloud:jira:${cloudId}:issue/${issue.id}`;
      const body = await queryGraph(GRAPH_QUERY,{id:ari},GRAPH_OPERATION);
      if (body?.errors?.length) return unavailable('QUERY_ERROR');
      const item = body?.data?.objects?.find?.(o=>o?.id===ari)?.data;
      if (item?.__typename!=='JiraWorkItem' || item.id!==ari || String(item.issueId)!==String(issue.id) || item.key!==issue.key) return unavailable('IDENTITY_MISMATCH');
      const h = body?.data?.jiraWorkItemHierarchy;
      if (!Array.isArray(h?.edges) || typeof h.pageInfo?.hasNextPage!=='boolean') return unavailable('HIERARCHY_UNAVAILABLE');
      const related = [...new Set(h.edges.map(e=>e?.node).filter(n=>n?.id!==ari && typeof n?.id==='string' && n.id.startsWith(`ari:cloud:jira:${cloudId}:issue/`) && validKey(n.key) && n.key!==issue.key).map(n=>n.key))].slice(0,25);
      return {status:'AVAILABLE',source:'TEAMWORK_GRAPH',issueKey:issue.key,dueDate:typeof item.dueAt==='string'?item.dueAt.slice(0,10):null,relatedIssueKeys:related,hasMore:h.pageInfo.hasNextPage,fetchedAt:new Date().toISOString()};
    } catch { return unavailable('UPSTREAM_UNAVAILABLE'); }
  };
}
