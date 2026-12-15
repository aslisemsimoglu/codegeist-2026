import {createDecisionGraphContext} from './decision-graph-context.js';
import Resolver from '@forge/resolver';
import api,{route} from '@forge/api';
import sql,{migrationRunner} from '@forge/sql';
import {createDueDateReader} from '../generated/core/jira-measurement.js';
import {createDecisionStore,DEV_DDL} from './decision-store.js';
import {createDecisionService} from './decision-service.js';
import {createReviewLedger,REVIEW_DDL} from './review-ledger.js';
import {activeEpisode} from './demo-monitor.js';
import {createSurfaceHandlers} from './surface-contract.js';
const wsMigrations=migrationRunner.enqueue('dd_decision_workspace_dev_v1_create',DEV_DDL);
const reviewMigrations=migrationRunner.enqueue('dd_demo_review_v1_create',REVIEW_DDL);
const service=createDecisionService({store:createDecisionStore(sql,()=>wsMigrations.run()),read:createDueDateReader(ref=>api.asUser().requestJira(route`/rest/api/3/issue/${ref}?fields=duedate`,{headers:{Accept:'application/json'}}))});
const ledger=createReviewLedger(sql,()=>reviewMigrations.run());
// The existing ledger is demo-scoped. Never expose a review key without current Jira permission.
async function reviewFor(actor,d){
  if(actor!==process.env.DD_MONITOR_ACTOR||d.status!=='DRIFTED'||d.title!=='Launch beta on Jan 10'||d.assumptions?.[0]?.source?.issueKey!=='KAN-1')return null;
  try {
    const detail=await service.getDecision(actor,d.id);const episode=activeEpisode(detail);
    if(!episode)return null;
    const row=await ledger.status(episode.id);
    if(row?.state!=='CREATED'||!/^KAN-\d+$/.test(row.issue_key??''))return null;
    const r=await api.asUser().requestJira(route`/rest/api/3/issue/${row.issue_key}?fields=summary`);
    return r.status===200?row.issue_key:null;
  }catch{console.warn('DD_REVIEW_PROJECTION_UNAVAILABLE');return null;}
}
const graphContext=createDecisionGraphContext({service,
  readIssue:async id=>{const r=await api.asUser().requestJira(route`/rest/api/3/issue/${id}?fields=duedate`,{headers:{Accept:'application/json'}});return r.ok?r.json():null;},
  queryGraph:async (query,vars,name)=>{const r=await api.asUser().requestTeamworkGraph(query,vars,name);if(!r.ok)throw Error('Graph unavailable');return r.json();}
});
async function graphDiagnostic(context){
  if(process.env.DD_GRAPH_PROBE!=='true')return null;
  const actor=context?.principal?.accountId??context?.accountId;
  const decisions=await service.listDecisions(actor);
  const d=decisions.find(x=>x.assumptions?.some(a=>a.source?.issueKey==='KAN-1'));
  if(!d)return 'GRAPH_CONTEXT: NO_DEMO_DECISION';
  const g=await graphContext(actor,{id:d.id,issueKey:'KAN-1'},context);
  return g.status==='AVAILABLE'?`GRAPH_CONTEXT: PASS | ISSUE: ${g.issueKey} | DUE: ${g.dueDate??'UNKNOWN'} | RELATED: ${g.relatedIssueKeys.join(', ')||'NONE'} | MORE: ${g.hasMore}`:`GRAPH_CONTEXT: ${g.reason}`;
}
const surfaces=createSurfaceHandlers(service,{reviewFor,graphFor:graphDiagnostic,graphContext,report:name=>console.error('DD_SURFACE_FAILED',name)});
const jira=new Resolver(),macro=new Resolver();
surfaces.registerJira(jira);surfaces.registerMacro(macro);
export const handler=jira.getDefinitions();
export const macroHandler=macro.getDefinitions();
