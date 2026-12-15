import api,{route} from '@forge/api';
import sql,{migrationRunner} from '@forge/sql';
import {createDueDateReader} from '../generated/core/jira-measurement.js';
import {createProjectRepository,PROJECT_DDL,validProject} from './project-store.js';
import {createProjectService} from './project-service.js';
const migrations=migrationRunner.enqueue('dd_project_workspace_v1_create',PROJECT_DDL);
export const repository=createProjectRepository(sql,()=>migrations.run());
export function projectReader(client){
 return async ref=>{
  let projectId=null;
  const read=createDueDateReader(async issue=>{
   const r=await client.requestJira(route`/rest/api/3/issue/${issue}?fields=duedate,project`,{headers:{Accept:'application/json'}});
   return {status:r.status,json:async()=>{const body=await r.json();const id=String(body?.fields?.project?.id??'');if(validProject(id))projectId=id;return body;}};
  });
  const m=await read(ref);
  if(['OBSERVED','MISSING_DUE_DATE'].includes(m.reason)&&!projectId)return {...m,reason:'INVALID_RESPONSE',issueId:null,issueKey:null,observedValue:null};
  return {...m,projectId};
 };
}
export const serviceFor=client=>createProjectService({repository,read:projectReader(client)});
// Defer asUser until the request is executing, not module initialization.
export const userService=serviceFor({requestJira:(...args)=>api.asUser().requestJira(...args)});
