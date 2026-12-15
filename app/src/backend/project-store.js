import {ServiceError} from './decision-store.js';
export const PROJECT_DDL = `CREATE TABLE IF NOT EXISTS dd_project_workspace_v1 (
 project_id VARCHAR(32) PRIMARY KEY, revision INT NOT NULL, document_json MEDIUMTEXT NOT NULL,
 last_scan BIGINT NOT NULL DEFAULT 0
)`;
export const validProject = x => typeof x==='string' && /^\d{1,32}$/.test(x);
const fail=(code,message)=>{throw new ServiceError(code,message);};
export function createProjectRepository(sql,migrate){
 const q=(s,...p)=>sql.prepare(s).bindParams(...p).execute();
 function project(id){if(!validProject(id))fail('INVALID_INPUT','Invalid project.');return id;}
 async function load(id){
  project(id);await migrate();const r=await q('SELECT revision, document_json FROM dd_project_workspace_v1 WHERE project_id = ?',id);
  if(!Array.isArray(r.rows)||r.rows.length>1)throw Error('Invalid project read');
  if(!r.rows.length)return {revision:0,decisions:[],events:[]};
  const row=r.rows[0], revision=Number(row.revision), doc=JSON.parse(row.document_json);
  if(!Number.isSafeInteger(revision)||revision<1||!Array.isArray(doc.decisions)||!Array.isArray(doc.events))throw Error('Invalid workspace document');
  return {revision,decisions:doc.decisions,events:doc.events};
 }
 async function save(id,previous,next){
  project(id);const json=JSON.stringify({decisions:next.decisions,events:next.events});
  if(Buffer.byteLength(json,'utf8')>300000)fail('LIMIT','Project workspace storage limit reached.');
  const revision=previous.revision+1;
  let r;
  if(previous.revision===0)r=await q('INSERT INTO dd_project_workspace_v1 (project_id, revision, document_json) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE revision = revision',id,revision,json);
  else r=await q('UPDATE dd_project_workspace_v1 SET revision = ?, document_json = ? WHERE project_id = ? AND revision = ?',revision,json,id,previous.revision);
  if(Number(r.rows?.affectedRows)!==1)fail('CONFLICT','Project workspace changed. Reload before retrying.');
  const actual=await load(id);
  if(actual.revision!==revision||JSON.stringify({decisions:actual.decisions,events:actual.events})!==json)fail('WRITE_UNCERTAIN','Write outcome uncertain. Reload before retrying.');
  return actual;
 }
 async function ids(scheduled=false){
  await migrate();const r=await q(scheduled?'SELECT project_id FROM dd_project_workspace_v1 ORDER BY last_scan ASC, project_id ASC LIMIT 5':'SELECT project_id FROM dd_project_workspace_v1 ORDER BY project_id ASC LIMIT 51');
  if(!Array.isArray(r.rows)||r.rows.some(x=>!validProject(x.project_id)))throw Error('Invalid project list');
  if(!scheduled&&r.rows.length>50)fail('LIMIT','Too many project workspaces for this release.');
  return r.rows.map(x=>x.project_id);
 }
 async function markScanned(id){await q('UPDATE dd_project_workspace_v1 SET last_scan = ? WHERE project_id = ?',Date.now(),project(id));}
 return {load,save,ids,markScanned,scoped:id=>({load:()=>load(id),save:(_actor,previous,next)=>save(id,previous,next)})};
}
