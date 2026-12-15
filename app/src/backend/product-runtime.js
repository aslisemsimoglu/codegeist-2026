import {createDecisionGraphContext} from './decision-graph-context.js';
import Resolver from '@forge/resolver';
import api,{route} from '@forge/api';
import {userService as service} from './project-runtime.js';
import {ledger} from './release-monitor-runtime.js';
import {createSurfaceHandlers} from './surface-contract.js';
async function reviewFor(actor,d){
  if(d.status!=='DRIFTED'||!d.reviewEpisodeId)return null;
  try {
    // d was returned by the permission-checking project service in this invocation.
    const row=await ledger.status(d.reviewEpisodeId);
    if(row?.state!=='CREATED'||!/^[A-Z][A-Z0-9_]*-\d+$/.test(row.issue_key??''))return null;
    const r=await api.asUser().requestJira(route`/rest/api/3/issue/${row.issue_key}?fields=summary`);
    return r.status===200?row.issue_key:null;
  }catch{console.warn('DD_REVIEW_PROJECTION_UNAVAILABLE');return null;}
}
const graphContext=createDecisionGraphContext({service,sharedAccess:true,
  readIssue:async id=>{const r=await api.asUser().requestJira(route`/rest/api/3/issue/${id}?fields=duedate`,{headers:{Accept:'application/json'}});return r.ok?r.json():null;},
  queryGraph:async (query,vars,name)=>{const r=await api.asUser().requestTeamworkGraph(query,vars,name);if(!r.ok)throw Error('Graph unavailable');return r.json();}
});
const surfaces=createSurfaceHandlers(service,{reviewFor,graphContext,report:name=>console.error('DD_SURFACE_FAILED',name)});
const jira=new Resolver(),macro=new Resolver();
surfaces.registerJira(jira);surfaces.registerMacro(macro);
export const handler=jira.getDefinitions();
export const macroHandler=macro.getDefinitions();
