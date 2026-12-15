import api,{route} from '@forge/api';
import sql,{migrationRunner} from '@forge/sql';
import {createDueDateReader} from '../generated/core/jira-measurement.js';
import {createDecisionStore,DEV_DDL} from './decision-store.js';
import {createDecisionService} from './decision-service.js';
import {acceptsEvent,monitor,activeEpisode,isDemoGraph} from './demo-monitor.js';
import {createReviewLedger,REVIEW_DDL} from './review-ledger.js';
const wsMigrations=migrationRunner.enqueue('dd_decision_workspace_dev_v1_create',DEV_DDL);
const reviewMigrations=migrationRunner.enqueue('dd_demo_review_v1_create',REVIEW_DDL);
const store=createDecisionStore(sql,()=>wsMigrations.run());
const ledger=createReviewLedger(sql,()=>reviewMigrations.run());
function serviceFor(client){return createDecisionService({store,read:createDueDateReader(ref=>client.requestJira(route`/rest/api/3/issue/${ref}?fields=duedate`,{headers:{Accept:'application/json'}}))});}
async function createReview(client,{episodeId,sourceId}){
 const r=await client.requestJira(route`/rest/api/3/issue/${sourceId}?fields=duedate,project,issuetype`,{headers:{Accept:'application/json'}});
 if(r.status!==200){console.warn('DD_REVIEW_PREFLIGHT_HTTP',r.status);return {status:'REJECTED'};}
 const source=await r.json(); const f=source.fields;
 if(String(source.id)!==sourceId||source.key!=='KAN-1'||f?.project?.key!=='KAN'||!(['Task','Görev'].includes(f?.issuetype?.name)||f?.issuetype?.untranslatedName==='Task')||f.issuetype.subtask!==false||!/^\d+$/.test(String(f.project.id))||!/^\d+$/.test(String(f.issuetype.id))) return {status:'REJECTED'};
 if(typeof f.duedate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(f.duedate)||f.duedate<='2027-01-05')return {status:'CANCELLED'};
 const body={fields:{project:{id:String(f.project.id)},issuetype:{id:String(f.issuetype.id)},summary:'Decision Drift review: KAN-1 milestone',labels:['decision-drift-demo','dd-review-'+episodeId],description:{type:'doc',version:1,content:[{type:'paragraph',content:[{type:'text',text:'Synthetic demo: KAN-1 is later than the agreed milestone. Reassess the launch decision and downstream dependencies.'}]}]}}};
 const result=await client.requestJira(route`/rest/api/3/issue`,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify(body)});
 if(result.status!==201){console.warn('DD_REVIEW_POST_HTTP',result.status);return {status:'UNCERTAIN'};}
 const data=await result.json(); if(!/^KAN-\d+$/.test(data.key??''))return {status:'UNCERTAIN'};
 return {status:'CREATED',key:data.key};
}
export async function onIssueUpdated(event){
 const owner=process.env.DD_MONITOR_ACTOR;
 if(!acceptsEvent(event,owner))return;
 try {const client=api.asUser(owner);const result=await monitor({event,owner,service:serviceFor(client),ledger,createReview:args=>createReview(client,args)});console.log('DD_MONITOR',result.status,result.key??'');}
 catch {console.error('DD_MONITOR_FAILED');}
}
export async function monitorStatus(context){
 const owner=process.env.DD_MONITOR_ACTOR;
 if(!owner||context?.accountId!==owner)return 'MONITOR: DISABLED_FOR_USER';
 const service=serviceFor(api.asUser()); const ds=await service.listDecisions(owner);
 if(!isDemoGraph(ds))return 'MONITOR: NOT_ENROLLED';
 const d=await service.getDecision(owner,ds[0].id); const episode=activeEpisode(d);
 const last=d.driftEvents.at(-1); const row=episode?await ledger.status(episode.id):null;
 // Recheck permission to view the task before returning its key.
 let key='NONE';
 if(row?.issue_key){const r=await api.asUser().requestJira(route`/rest/api/3/issue/${row.issue_key}?fields=summary`);if(r.status===200)key=row.issue_key;}
 return `MONITOR: ENABLED | LAST_TRIGGER: ${last?.trigger??'NONE'} | REVIEW: ${row?.state??'NONE'} | REVIEW_KEY: ${key}`;
}
