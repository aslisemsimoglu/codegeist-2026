import api, { route } from '@forge/api';
import sql, { migrationRunner } from '@forge/sql';
import { createDueDateReader } from '../generated/core/jira-measurement.js';
import { createDecisionStore, DEV_DDL, ServiceError } from './decision-store.js';
import { createDecisionService } from './decision-service.js';
// DEV ONLY. Register solely in backend-runtime-probe; never in production or shared UI without review.
const migrations = migrationRunner.enqueue('dd_decision_workspace_dev_v1_create', DEV_DDL);
const store = createDecisionStore(sql, () => migrations.run());
const service = createDecisionService({store, read:createDueDateReader(ref=>api.asUser().requestJira(route`/rest/api/3/issue/${ref}?fields=duedate`,{headers:{Accept:'application/json'}}))});
function actor(context) {
  if(typeof context?.accountId!=='string' || !context.accountId) throw new ServiceError('UNAUTHORIZED','Sign in required.');
  return context.accountId;
}
export function registerDecisionResolvers(resolver) {
  const handlers={listDecisions:(a)=>service.listDecisions(a),getDecision:(a,p)=>service.getDecision(a,p?.id),createDecision:(a,p)=>service.createDecision(a,p),getDecisionsForIssue:(a,p)=>service.getDecisionsForIssue(a,p?.issueKey),checkDecision:(a,p)=>service.checkDecision(a,p?.id)};
  for(const [name,fn] of Object.entries(handlers)) resolver.define(name,async({context,payload})=>{
    try { return {ok:true,data:await fn(actor(context),payload)}; }
    catch(e) { if(e instanceof ServiceError) return {ok:false,error:{code:e.code,message:e.message}}; console.error('DD_DEV_SERVICE_FAILED',name); return {ok:false,error:{code:'INTERNAL_ERROR',message:'Operation failed. Reload before retrying.'}}; }
  });
}
// Explicitly limited synthetic seed on the development probe only.
export async function runDecisionWorkspaceProbe(context) {
  const a=actor(context);
  const seed=await service.seedDemo(a);
  const decisions=await service.listDecisions(a);
  // Exercise the same service that the future UI calls; refresh actual persisted state.
  const newEvents=decisions.length && !seed.created && process.env.DD_MONITOR_ACTOR !== a ? await service.checkDecision(a,decisions[0].id) : [];
  const stored=await service.listDecisions(a);
  const related=await service.getDecisionsForIssue(a,'KAN-1');
  const detail=stored.length ? await service.getDecision(a,stored[0].id) : null;
  return `WORKSPACE: PASS | SEED: ${seed.created?'CREATED':'EXISTS'} | DECISIONS: ${stored.length} | RELATED: ${related.length} | STORED: ${stored.map(d=>`${d.status}/${d.healthScore??'UNKNOWN'}`).join(',')} | NEW_EVENTS: ${newEvents.length} | FIRST_HISTORY: ${detail?.driftEvents.length??0}`;
}
