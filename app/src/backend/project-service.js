import {createDecisionService} from './decision-service.js';
import {ServiceError} from './decision-store.js';
import {validProject} from './project-store.js';
const fail=(code,message)=>{throw new ServiceError(code,message);};
const denied=e=>['SOURCE_INACCESSIBLE','UNAUTHORIZED','NOT_FOUND'].includes(e?.code);
const usable=m=>m&&['OBSERVED','MISSING_DUE_DATE'].includes(m.reason)&&validProject(m.projectId);
function actor(a){if(typeof a!=='string'||!a||a.length>256)fail('UNAUTHORIZED','Sign in required.');}
export function createProjectService({repository,read,now,uuid}){
 function scoped(id){
  if(!validProject(id))fail('INVALID_INPUT','Invalid Jira project.');
  return createDecisionService({store:repository.scoped(id),shared:true,projectId:id,now,uuid,read:async ref=>{
   const m=await read(ref);
   if(m&&['OBSERVED','MISSING_DUE_DATE'].includes(m.reason)&&m.projectId!==id)return {issueRef:ref,reason:'UNAUTHORIZED',issueId:null,issueKey:null,observedValue:null};
   return m;
  }});
 }
 async function projectOf(ref){
  if(typeof ref!=='string'||! /^(?:\d{1,32}|[A-Za-z][A-Za-z0-9_]{0,99}-\d{1,32})$/.test(ref))fail('INVALID_INPUT','Invalid Jira issue.');
  const m=await read(ref.toUpperCase());
  if(!usable(m))fail(['RATE_LIMITED','UPSTREAM_ERROR','INVALID_RESPONSE'].includes(m?.reason)?'SOURCE_UNAVAILABLE':'SOURCE_INACCESSIBLE','Jira source unavailable or access denied.');
  return m.projectId;
 }
 async function find(a,id){
  actor(a);if(typeof id!=='string'||!id||id.length>128)fail('NOT_FOUND','Decision not found.');
  for(const p of await repository.ids()){
   const s=await repository.load(p);
   if(s.decisions.some(d=>d.id===id)){
    try{await scoped(p).getDecision(a,id);return p;}catch(e){if(denied(e))break;throw e;}
   }
  }
  fail('NOT_FOUND','Decision not found or unavailable.');
 }
 return {
  scoped,projectOf,
  async listDecisions(a){actor(a);const out=[];for(const p of await repository.ids()){
   try{out.push(...await scoped(p).listDecisions(a));}catch(e){if(!denied(e))throw e;}
  }return out;},
  async getDecision(a,id){return scoped(await find(a,id)).getDecision(a,id);},
  async getDecisionsForIssue(a,key){actor(a);const p=await projectOf(key);try{return await scoped(p).getDecisionsForIssue(a,key);}catch(e){if(denied(e))return [];throw e;}},
  async createDecision(a,payload){
   actor(a);
   // A new project-wide record is never inferred from a legacy private payload.
   if(payload?.shareWithProject!==true)fail('SHARING_CONFIRMATION_REQUIRED','Confirm project sharing and automatic review before creating a decision.');
   if(!Array.isArray(payload.assumptions)||!payload.assumptions.length||payload.assumptions.length>10)fail('INVALID_INPUT','One to ten assumptions are required.');
   const p=await projectOf(payload.assumptions[0]?.source?.issueKey);
   for(const assumption of payload.assumptions.slice(1))if(await projectOf(assumption?.source?.issueKey)!==p)fail('INVALID_INPUT','All sources must belong to the same Jira project.');
   const ids=await repository.ids();
   if(!ids.includes(p)&&ids.length>=50)fail('LIMIT','Project workspace limit reached.');
   return scoped(p).createDecision(a,payload);
  },
  async checkDecision(a,id){return scoped(await find(a,id)).checkDecision(a,id);}
 };
}
