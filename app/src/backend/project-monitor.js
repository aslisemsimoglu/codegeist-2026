// Pure coordinator; no event actor or client payload grants authority.
export function eventIssueId(event){
 if(event?.eventType!=='avi:jira:updated:issue'||event.selfGenerated===true)return null;
 const id=String(event.issue?.id??'');return /^\d{1,32}$/.test(id)?id:null;
}
export async function evaluateProject({projectId,service,ledger,trigger,issueId=null,prepareReview,report=()=>{}}){
 const actor='system';
 const before=await service.listDecisions(actor);
 if(!before.length||issueId&&!before.some(d=>d.assumptions.some(a=>a.source.issueId===issueId)))return {status:'IGNORED',reviews:0};
 await service.checkDecision(actor,before[0].id,trigger);
 const decisions=await service.listDecisions(actor);
 let reviews=0;
 for(const d of decisions){
  if(d.status!=='DRIFTED'||!d.reviewEpisodeId||reviews>=5)continue;
  try {
   if(await ledger.status(d.reviewEpisodeId))continue;
   // Reauthorize and validate current source before claiming the external side effect.
   const post=await prepareReview(projectId,d);
   if(!post)continue;
   const claim=await ledger.reserve(d.reviewEpisodeId);
   if(!claim.claimed)continue;
   reviews++;
   let result;
   try{result=await post();}catch{result={status:'UNCERTAIN'};}
   try{await ledger.finish(d.reviewEpisodeId,claim.token,result.status,result.key??null);}catch{report('REVIEW_LEDGER_UNCERTAIN');}
  }catch{report('REVIEW_PREFLIGHT_UNAVAILABLE');}
 }
 return {status:'EVALUATED',reviews};
}
export async function scanProjects({repository,run,report=()=>{}}){
 const ids=await repository.ids(true);let evaluated=0,failed=0;
 for(const projectId of ids){
  try{await run(projectId);evaluated++;}catch{failed++;report('PROJECT_SCAN_FAILED');}
  finally{try{await repository.markScanned(projectId);}catch{report('SCAN_CURSOR_FAILED');}}
 }
 return {evaluated,failed};
}
