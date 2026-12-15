import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecisionGraphContext,GRAPH_OPERATION} from '../../src/backend/decision-graph-context.js';
const ari='ari:cloud:jira:site:issue/12';
const decision={id:'d',ownerAccountId:'actor',assumptions:[{source:{product:'jira',issueId:'12',issueKey:'KAN-1'}}]};
function setup({d=decision, issue={id:'12',key:'KAN-1'},body,deny=false}={}){
  let calls=0;
  const run=createDecisionGraphContext({service:{getDecision:async(a,id)=>{assert.equal(a,'actor');assert.equal(id,'d');if(deny)throw Error('denied');return d;}},readIssue:async id=>{assert.equal(id,'12');return issue;},queryGraph:async(q,v,n)=>{calls++;assert.match(q,/jiraWorkItemHierarchy/);assert.deepEqual(v,{id:ari});assert.equal(n,GRAPH_OPERATION);return body??{data:{objects:[{id:ari,data:{__typename:'JiraWorkItem',id:ari,issueId:'12',key:'KAN-1',dueAt:'2027-01-12T00:00:00Z'}}],jiraWorkItemHierarchy:{edges:[{node:{id:'ari:cloud:jira:site:issue/13',key:'KAN-2'}},{node:{id:'ari:cloud:jira:site:issue/13',key:'KAN-2'}},{node:{id:'ari:cloud:jira:other:issue/14',key:'OTHER-1'}}],pageInfo:{hasNextPage:false}}}};}});
  return {run:(payload={id:'d'},context={cloudId:'site'})=>run('actor',payload,context),calls:()=>calls};
}
test('returns structured Graph evidence, deduplicated and site-bound',async()=>{const r=await setup().run();assert.equal(r.status,'AVAILABLE');assert.equal(r.dueDate,'2027-01-12');assert.deepEqual(r.relatedIssueKeys,['KAN-2']);assert.equal(r.hasMore,false);});
test('rejects issue not attached to authorized decision',async()=>{const s=setup();assert.equal((await s.run({id:'d',issueKey:'KAN-99'})).reason,'SOURCE_NOT_FOUND');assert.equal(s.calls(),0);});
test('owner mismatch fails before Graph',async()=>{const s=setup({d:{...decision,ownerAccountId:'other'}});assert.equal((await s.run()).reason,'OWNER_MISMATCH');assert.equal(s.calls(),0);});
test('permission denial propagates before Graph',async()=>{const s=setup({deny:true});await assert.rejects(s.run());assert.equal(s.calls(),0);});
test('source identity mismatch fails closed',async()=>{const s=setup({issue:{id:'13',key:'KAN-1'}});assert.equal((await s.run()).reason,'SOURCE_INACCESSIBLE');assert.equal(s.calls(),0);});
test('Graph errors are unavailable rather than empty successful evidence',async()=>{assert.equal((await setup({body:{errors:[{message:'denied'}]}}).run()).reason,'QUERY_ERROR');});
test('missing trusted cloud context blocks Graph',async()=>{const s=setup();assert.equal((await s.run({id:'d',cloudId:'site'},{})).reason,'CONTEXT_UNAVAILABLE');assert.equal(s.calls(),0);});
