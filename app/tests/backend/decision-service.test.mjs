import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecisionStore} from '../../src/backend/decision-store.js';
import {createDecisionService} from '../../src/backend/decision-service.js';
function fixture(){
 const rows=new Map(); let date='2027-01-05', reason='OBSERVED', writes=0;
 const sql={prepare(q){return {bindParams(...p){return {async execute(){
  if(q.startsWith('SELECT'))return {rows:rows.has(p[0])?[structuredClone(rows.get(p[0]))]:[]};
  if(q.startsWith('INSERT')){if(rows.has(p[0]))return {rows:{affectedRows:0}};rows.set(p[0],{revision:p[1],document_json:p[2]});writes++;return {rows:{affectedRows:1}};}
  if(q.startsWith('UPDATE')){const [revision,document_json,key,old]=p;if(rows.get(key)?.revision!==old)return {rows:{affectedRows:0}};rows.set(key,{revision,document_json});writes++;return {rows:{affectedRows:1}};}
  throw Error('unexpected SQL');
 }}}}}};
 const store=createDecisionStore(sql,async()=>{});
 const service=createDecisionService({store,read:async ref=>({issueRef:ref,issueId:'10001',issueKey:'KAN-1',reason,observedValue:reason==='OBSERVED'?date:null})});
 return {service,store,setDate:d=>date=d,setReason:r=>reason=r,writes:()=>writes};
}
const payload={title:'Test decision',assumptions:[{description:'A',source:{product:'jira',field:'duedate',issueKey:'KAN-1'},operator:'<=',expectedValue:'2027-01-05'}]};
test('seed creates two real records; repeat seed does not write',async()=>{const f=fixture();assert.deepEqual(await f.service.seedDemo('a'),{created:true,count:2});assert.deepEqual(await f.service.seedDemo('a'),{created:false,count:2});assert.equal(f.writes(),1);});
test('create validates and ignores client-owned status and owner',async()=>{const f=fixture();const d=await f.service.createDecision('a',{...payload,status:'DRIFTED',ownerAccountId:'b',healthScore:0});assert.equal(d.status,'VALID');assert.equal(d.ownerAccountId,'a');assert.equal(d.healthScore,100);assert.equal(d.assumptions[0].source.issueId,'10001');});
test('get/list/related use compatible shapes and stable issue ID',async()=>{const f=fixture();const d=await f.service.createDecision('a',payload);assert.deepEqual(await f.service.listDecisions('a'),[d]);assert.equal((await f.service.getDecision('a',d.id)).driftEvents.length,0);assert.equal((await f.service.getDecisionsForIssue('a','KAN-1'))[0].id,d.id);});
test('real evaluation records direct drift and propagated risk once, then recovery',async()=>{const f=fixture();await f.service.seedDemo('a');const [d]=await f.service.listDecisions('a');f.setDate('2027-01-12');const e=await f.service.checkDecision('a',d.id);assert.deepEqual(e.map(x=>x.type),['DRIFT','RISK_PROPAGATED']);const result=await f.service.listDecisions('a');assert.deepEqual(result.map(x=>[x.status,x.healthScore]),[['DRIFTED',50],['AT_RISK',100]]);assert.equal((await f.service.checkDecision('a',d.id)).length,0);f.setDate('2027-01-05');assert.equal((await f.service.checkDecision('a',d.id)).filter(x=>x.type==='RECOVERED').length,2);assert.deepEqual((await f.service.listDecisions('a')).map(x=>x.status),['VALID','VALID']);});
test('actor isolation and foreign ID denial',async()=>{const f=fixture();const d=await f.service.createDecision('a',payload);assert.deepEqual(await f.service.listDecisions('b'),[]);await assert.rejects(f.service.getDecision('b',d.id),{code:'NOT_FOUND'});});
test('unknown dependencies rejected',async()=>{const f=fixture();await assert.rejects(f.service.createDecision('a',{...payload,dependsOn:['missing']}),{code:'INVALID_INPUT'});assert.equal(f.writes(),0);});
test('invalid date and weight rejected',async()=>{const f=fixture();for(const a of [{expectedValue:'2027-02-30'},{weight:-1}])await assert.rejects(f.service.createDecision('a',{...payload,assumptions:[{...payload.assumptions[0],...a}]}),{code:'INVALID_INPUT'});assert.equal(f.writes(),0);});
test('permission revocation denies read and write',async()=>{const f=fixture();const d=await f.service.createDecision('a',payload);f.setReason('UNAUTHORIZED');await assert.rejects(f.service.listDecisions('a'),{code:'SOURCE_INACCESSIBLE'});await assert.rejects(f.service.checkDecision('a',d.id),{code:'SOURCE_INACCESSIBLE'});assert.equal(f.writes(),1);});
test('rate limiting does not overwrite known results',async()=>{const f=fixture();const d=await f.service.createDecision('a',payload);f.setReason('RATE_LIMITED');await assert.rejects(f.service.checkDecision('a',d.id),{code:'SOURCE_UNAVAILABLE'});assert.equal(f.writes(),1);});
test('missing due date yields UNKNOWN rather than false health',async()=>{const f=fixture();f.setReason('MISSING_DUE_DATE');const d=await f.service.createDecision('a',payload);assert.equal(d.status,'UNKNOWN');assert.equal(d.healthScore,null);});
test('optimistic concurrency rejects stale update',async()=>{const f=fixture();const empty=await f.store.load('a');const state=await f.store.save('a',empty,{decisions:[],events:[]});await f.store.save('a',state,{decisions:[],events:[]});await assert.rejects(f.store.save('a',state,{decisions:[],events:[]}),{code:'CONFLICT'});});
test('concurrent initialization cannot overwrite existing workspace',async()=>{const f=fixture();const empty=await f.store.load('a');await f.store.save('a',empty,{decisions:[],events:[]});await assert.rejects(f.store.save('a',empty,{decisions:[{id:'other'}],events:[]}),{code:'CONFLICT'});});
test('missing actor rejects before SQL writes',async()=>{const f=fixture();await assert.rejects(f.service.seedDemo(''),{code:'UNAUTHORIZED'});assert.equal(f.writes(),0);});
