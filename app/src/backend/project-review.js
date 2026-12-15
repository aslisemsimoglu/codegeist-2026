import {evaluateDueDate} from '../generated/core/drift.js';
const numeric=x=>/^\d{1,32}$/.test(String(x??''));
const episode=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/i.test(x);
// No arbitrary client actor, project, issue type, or task body. Runtime injects owner's trusted Jira client.
export async function prepareProjectReview({projectId,decision,getDecision,readIssue,getTypes,postIssue,report=()=>{}}){
 if(!numeric(projectId)||!episode(decision.reviewEpisodeId))return null;
 const current=await getDecision();
 if(current.id!==decision.id||current.ownerAccountId!==decision.ownerAccountId||current.status!=='DRIFTED'||current.reviewEpisodeId!==decision.reviewEpisodeId)return null;
 const a=current.assumptions.find(x=>x.status==='BROKEN');
 if(!a||!numeric(a.source.issueId))return null;
 function verified(source){const f=source?.fields;return String(source?.id)===a.source.issueId&&String(f?.project?.id)===projectId&&f?.security===null&&evaluateDueDate(a,f.duedate).status==='BROKEN';}
 const source=await readIssue(a.source.issueId);
 if(!verified(source)){report('REVIEW_SOURCE_NOT_ELIGIBLE');return null;}
 const types=await getTypes();if(!Array.isArray(types)){report('REVIEW_CREATE_METADATA_UNAVAILABLE');return null;}
 const standard=types.filter(t=>t.subtask===false&&numeric(t.id));
 const task=standard.find(t=>['Task','Görev'].includes(t.name)||t.untranslatedName==='Task')??standard.find(t=>String(t.id)===String(source.fields.issuetype?.id)&&source.fields.issuetype?.hierarchyLevel===0);
 if(!task){report('REVIEW_ISSUE_TYPE_UNAVAILABLE');return null;}
 // Generic task only; no potentially restricted source keys, decision titles or assumptions in Jira.
 const body={fields:{project:{id:projectId},issuetype:{id:String(task.id)},summary:'Decision Drift: review required',labels:['decision-drift-review','dd-review-'+current.reviewEpisodeId],description:{type:'doc',version:1,content:[{type:'paragraph',content:[{type:'text',text:'A monitored decision requires review. Open Decision Drift to view authorized evidence.'}]}]}}};
 return async()=>{
  const latest=await getDecision();
  if(latest.id!==current.id||latest.ownerAccountId!==current.ownerAccountId||latest.status!=='DRIFTED'||latest.reviewEpisodeId!==current.reviewEpisodeId)return {status:'CANCELLED'};
  const fresh=await readIssue(a.source.issueId);
  if(!verified(fresh))return {status:'CANCELLED'};
  const created=await postIssue(body);
  return /^[A-Z][A-Z0-9_]*-\d+$/.test(created?.key??'')?{status:'CREATED',key:created.key}:{status:'UNCERTAIN'};
 };
}
