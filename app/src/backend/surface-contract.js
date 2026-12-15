import {ServiceError} from './decision-store.js';

export function trustedActor(context) {
  const direct=context?.accountId, principal=context?.principal?.accountId;
  if (direct && principal && direct!==principal) throw new ServiceError('UNAUTHORIZED','Identity mismatch.');
  const actor=principal??direct;
  if(typeof actor!=='string'||!actor||actor.length>256) throw new ServiceError('UNAUTHORIZED','Sign in required.');
  return actor;
}
// Use the invoking user's authorized project records; never trust a user ID in payload.
export function createSurfaceHandlers(service, {reviewFor=async()=>null, graphFor=async()=>null, graphContext, report=()=>{}}={}) {
  async function enrich(actor,d) {
    const key=await reviewFor(actor,d);
    return {...d,reviewIssueKey:key??null};
  }
  const jira={
    getText:async(a,p,c)=> (await graphFor(c)) ?? 'Decision Drift backend ready.',
    listDecisions:async a=>Promise.all((await service.listDecisions(a)).map(d=>enrich(a,d))),
    getDecision:async(a,p)=>enrich(a,await service.getDecision(a,p?.id)),
    createDecision:async(a,p)=>service.createDecision(a,p),
    getDecisionsForIssue:async(a,p)=>Promise.all((await service.getDecisionsForIssue(a,p?.issueKey)).map(d=>enrich(a,d))),
    checkDecision:async(a,p)=>service.checkDecision(a,p?.id)
  };
  if(graphContext) jira.getDecisionContext=(a,p,c)=>graphContext(a,p,c);
  const macro={listDecisionCards:async a=>{
    const ds=await service.listDecisions(a);
    return ds.map(d=>({id:d.id,title:d.title,status:d.status,healthScore:d.healthScore,updatedAt:d.updatedAt,
      assumptions:d.assumptions.map(x=>({issueKey:x.source.issueKey,operator:x.operator,expectedValue:x.expectedValue,lastObservedValue:x.lastObservedValue,status:x.status})),
      riskSourceTitles:ds.filter(x=>d.riskSources.includes(x.id)).map(x=>x.title)}));
  }};
  function register(resolver, table) {
    for(const [name,fn] of Object.entries(table)) resolver.define(name,async({context,payload})=>{
      try {const data=await fn(trustedActor(context),payload,context);return name==='getText'?data:{ok:true,data};}
      catch(e){if(e instanceof ServiceError)return {ok:false,error:{code:e.code,message:e.message}};report(name);return {ok:false,error:{code:'INTERNAL_ERROR',message:'Operation failed. Reload before retrying.'}};}
    });
  }
  return {registerJira:r=>register(r,jira),registerMacro:r=>register(r,macro)};
}
