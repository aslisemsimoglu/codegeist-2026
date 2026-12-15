import api,{route} from '@forge/api';
import sql,{migrationRunner} from '@forge/sql';
import {prepareProjectReview} from './project-review.js';
import {repository,serviceFor,projectReader} from './project-runtime.js';
import {createReviewLedger,REVIEW_DDL} from './review-ledger.js';
import {eventIssueId,evaluateProject,scanProjects} from './project-monitor.js';
const migrations=migrationRunner.enqueue('dd_demo_review_v1_create',REVIEW_DDL);
export const ledger=createReviewLedger(sql,()=>migrations.run());
const report=code=>console.warn('DD_RELEASE_MONITOR',code);
const headers={Accept:'application/json'};
async function prepareReview(projectId,decision){
 if(typeof decision.ownerAccountId!=='string'||!decision.ownerAccountId||decision.ownerAccountId.length>256)return null;
 const client=api.asUser(decision.ownerAccountId);
 const service=serviceFor(client).scoped(projectId);
 return prepareProjectReview({projectId,decision,report,
  getDecision:()=>service.getDecision(decision.ownerAccountId,decision.id),
  readIssue:async id=>{const r=await client.requestJira(route`/rest/api/3/issue/${id}?fields=duedate,project,issuetype,security`,{headers});return r.status===200?r.json():null;},
  getTypes:async()=>{const r=await client.requestJira(route`/rest/api/3/issue/createmeta/${projectId}/issuetypes?maxResults=50`,{headers});return r.status===200?(await r.json()).issueTypes:null;},
  postIssue:async body=>{const r=await client.requestJira(route`/rest/api/3/issue`,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});if(r.status!==201){report('REVIEW_POST_'+r.status);return null;}return r.json();}
 });
}
async function run(projectId,trigger,issueId=null){
 const service=serviceFor(api.asApp()).scoped(projectId);
 return evaluateProject({projectId,service,ledger,trigger,issueId,prepareReview,report});
}
export async function onIssueUpdated(event){
 const id=eventIssueId(event);if(!id)return;
 try{
  const m=await projectReader(api.asApp())(id);
  if(!m.projectId||m.issueId!==id)return;
  const state=await repository.load(m.projectId);
  if(!state.decisions.some(d=>d.assumptions.some(a=>a.source.issueId===id)))return;
  const result=await run(m.projectId,'JIRA_UPDATE',id);
  console.log('DD_RELEASE_EVENT',result.status,result.reviews);
 }catch{report('EVENT_FAILED');}
}
export async function scheduledScan(){
 try{const result=await scanProjects({repository,run:p=>run(p,'SCHEDULED_SCAN'),report});console.log('DD_RELEASE_SCAN',result.evaluated,result.failed);return result.failed?{statusCode:500,body:'Some projects unavailable'}:{statusCode:204};}
 catch{report('SCAN_FAILED');return {statusCode:500,body:'Scan unavailable'};}
}
