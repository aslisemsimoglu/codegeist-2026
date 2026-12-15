import {randomUUID} from 'node:crypto';
export const REVIEW_DDL=`CREATE TABLE IF NOT EXISTS dd_demo_review_v1 (
 episode_id VARCHAR(64) PRIMARY KEY, claim_token CHAR(36) NOT NULL,
 state VARCHAR(24) NOT NULL, issue_key VARCHAR(40) NULL)`;
export function createReviewLedger(sql,migrate,uuid=randomUUID){
 const q=(s,...p)=>sql.prepare(s).bindParams(...p).execute();
 const get=async id=>{const r=await q('SELECT claim_token, state, issue_key FROM dd_demo_review_v1 WHERE episode_id = ?',id);if(!Array.isArray(r.rows)||r.rows.length>1)throw Error('Invalid ledger result');return r.rows[0]??null;};
 return {
  async reserve(id){
   if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))throw Error('Invalid episode');
   await migrate(); const token=uuid();
   await q('INSERT INTO dd_demo_review_v1 (episode_id, claim_token, state, issue_key) VALUES (?, ?, ?, NULL) ON DUPLICATE KEY UPDATE episode_id = episode_id',id,token,'RESERVED');
   const row=await get(id); if(!row)throw Error('Reservation missing');
   return {claimed:row.claim_token===token&&row.state==='RESERVED',token,status:row.state,key:row.issue_key};
  },
  async finish(id,token,status,key){
   if(!['CREATED','CANCELLED','UNCERTAIN','REJECTED'].includes(status))throw Error('Invalid result');
   await q('UPDATE dd_demo_review_v1 SET state = ?, issue_key = ? WHERE episode_id = ? AND claim_token = ? AND state = ?',status,key,id,token,'RESERVED');
   const row=await get(id); if(!row||row.claim_token!==token||row.state!==status||row.issue_key!==key)throw Error('Review write uncertain');
  },
  async status(id){await migrate();return await get(id);}
 };
}
