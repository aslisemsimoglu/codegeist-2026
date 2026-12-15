import { randomUUID } from 'node:crypto';
import { evaluateDueDate } from '../generated/core/drift.js';
import { evaluateBatch } from '../generated/core/evaluation-batch.js';
import { isIssueRef } from '../generated/core/jira-measurement.js';
import { ServiceError } from './decision-store.js';
const fail = (code, message) => { throw new ServiceError(code, message); };
const object = x => x && typeof x === 'object' && !Array.isArray(x);
function text(x, max, optional=false) {
  if (optional && (x === undefined || x === null)) return '';
  if (typeof x !== 'string' || x.length > max || (!optional && !x.trim())) fail('INVALID_INPUT','Invalid text field.');
  return x.trim();
}
function ref(x) {
  if (typeof x !== 'string' || !isIssueRef(x)) fail('INVALID_INPUT','Invalid Jira issue reference.');
  return x.toUpperCase();
}
const readable = m => m && ['OBSERVED','MISSING_DUE_DATE'].includes(m.reason) && m.issueId && m.issueKey;
const measurementFailure = m => fail(m?.reason === 'RATE_LIMITED' || m?.reason === 'UPSTREAM_ERROR' || m?.reason === 'INVALID_RESPONSE' ? 'SOURCE_UNAVAILABLE' : 'SOURCE_INACCESSIBLE', 'Jira source is unavailable or access is denied.');
export function createDecisionService({store, read, now=()=>new Date().toISOString(), uuid=randomUUID, shared=false, projectId=null}) {
  // Legacy owner store or explicitly shared project store; authorize every source before exposing or updating the graph.
  function cachedReader() {
    const cache = new Map();
    return async issue => {
      const key = ref(issue);
      if (!cache.has(key)) cache.set(key, Promise.resolve().then(()=>read(key)));
      const m = await cache.get(key);
      if (!readable(m) || m.issueRef?.toUpperCase() !== key) measurementFailure(m);
      if (m.issueId !== key && !cache.has(m.issueId)) cache.set(m.issueId, Promise.resolve({...m,issueRef:m.issueId}));
      return m;
    };
  }
  async function load(actor, reader) {
    if(typeof actor!=='string'||!actor||actor.length>256)fail('UNAUTHORIZED','Sign in required.');
    const state = await store.load(actor);
    for (const d of state.decisions) {
      if (!shared && d.ownerAccountId !== actor) fail('UNAUTHORIZED','Workspace owner mismatch.');
      if(shared && (d.projectId!==projectId||d.visibility!=='PROJECT'))fail('UNAUTHORIZED','Project workspace identity mismatch.');
      for (const a of d.assumptions) {
        const m = await reader(a.source.issueId);
        if (m.issueId !== a.source.issueId) fail('SOURCE_INACCESSIBLE','Jira source identity changed.');
      }
    }
    return state;
  }
  function locate(state,id) {
    const d = state.decisions.find(d=>d.id===id);
    if (!d) fail('NOT_FOUND','Decision not found.');
    return d;
  }
  async function draft(actor, payload, state, reader) {
    if (!object(payload)) fail('INVALID_INPUT','Invalid creation payload.');
    if (state.decisions.length >= 30) fail('LIMIT','Development decision limit reached.');
    const title = text(payload.title,200), description=text(payload.description,2000,true);
    const dependsOn = payload.dependsOn ?? [];
    if (!Array.isArray(dependsOn) || dependsOn.length>30 || new Set(dependsOn).size!==dependsOn.length || dependsOn.some(id=>typeof id!=='string' || !state.decisions.some(d=>d.id===id))) fail('INVALID_INPUT','Unknown or duplicate dependency.');
    if (!Array.isArray(payload.assumptions) || !payload.assumptions.length || payload.assumptions.length>10 || state.decisions.reduce((n,d)=>n+d.assumptions.length,0)+payload.assumptions.length>50) fail('INVALID_INPUT','One to ten assumptions are required; workspace limit is fifty.');
    const id=uuid(), at=now(), assumptions=[];
    for (const a of payload.assumptions) {
      if (!object(a) || a.source?.product!=='jira' || a.source?.field!=='duedate') fail('INVALID_INPUT','Only Jira due dates are supported.');
      const issue=ref(a.source.issueKey), expectedValue=text(a.expectedValue,10), operator=a.operator, toleranceDays=a.toleranceDays??14, weight=a.weight??1;
      if (typeof toleranceDays!=='number' || !Number.isFinite(toleranceDays) || toleranceDays<=0 || toleranceDays>3650 || typeof weight!=='number' || !Number.isFinite(weight) || weight<=0 || weight>10000) fail('INVALID_INPUT','Invalid tolerance or weight.');
      try { evaluateDueDate({expectedValue,operator,toleranceDays},null); } catch { fail('INVALID_INPUT','Invalid date or comparison.'); }
      const m=await reader(issue);
      if (m.issueKey.toUpperCase()!==issue && m.issueId!==issue) fail('INVALID_INPUT','Issue identity mismatch.');
      assumptions.push({id:uuid(),decisionId:id,description:text(a.description,500),source:{product:'jira',field:'duedate',issueKey:m.issueKey,issueId:m.issueId},operator,expectedValue,toleranceDays,weight,baselineValue:m.observedValue,baselineAt:at,lastObservedValue:null,lastCheckedAt:null,status:'UNKNOWN',driftScore:null});
    }
    const refs=new Set([...state.decisions.flatMap(d=>d.assumptions.map(a=>a.source.issueId)),...assumptions.map(a=>a.source.issueId)]);
    if(refs.size>25) fail('LIMIT','Jira source limit reached.');
    return {id,title,description,ownerAccountId:actor,...(shared?{projectId,visibility:'PROJECT'}:{}),status:'UNKNOWN',healthScore:null,dependsOn:[...dependsOn],reviewIssueKey:null,confluencePageId:null,contextSnapshot:null,riskSources:[],createdAt:at,updatedAt:at,assumptions};
  }
  async function evaluate(state,reader,trigger='MANUAL') {
    const byId=await evaluateBatch(state.decisions.map(d=>({id:d.id,dependsOn:d.dependsOn,assumptions:d.assumptions.map(a=>({id:a.id,issueRef:a.source.issueId,operator:a.operator,expectedValue:a.expectedValue,toleranceDays:a.toleranceDays,weight:a.weight}))})),reader);
    const events=[], at=now();
    const decisions=state.decisions.map((d,i)=>{
      const r=byId[i];
      const push=(type,a=null,root=null)=>events.push({id:uuid(),decisionId:d.id,assumptionId:a?.id??null,type,expectedValue:a?.expectedValue??null,observedValue:a?.lastObservedValue??null,driftScore:a?.driftScore??null,propagatedFromDecisionId:root,trigger,detectedAt:at});
      const assumptions=d.assumptions.map((a,j)=>{
        const m=r.assumptions[j];
        const updated={...a,source:{...a.source,issueKey:m.measurement.issueKey??a.source.issueKey},lastObservedValue:m.measurement.observedValue,status:m.status,driftScore:m.driftScore,lastCheckedAt:at};
        const last=state.events.findLast(e=>e.decisionId===d.id&&e.assumptionId===a.id&&['DRIFT','RECOVERED'].includes(e.type));
        const open=last?.type==='DRIFT'||(!last&&a.status==='BROKEN');
        if (m.status==='BROKEN' && !open) push('DRIFT',updated);
        if (m.status==='HOLDING' && open) push('RECOVERED',updated);
        return updated;
      });
      for(const root of r.riskSources) if(!d.riskSources.includes(root)) push('RISK_PROPAGATED',null,root);
      for(const root of d.riskSources) if(!r.riskSources.includes(root) && r.status==='VALID') push('RECOVERED',null,root);
      const next={...d,status:r.status,healthScore:r.healthScore,riskSources:r.riskSources,assumptions,updatedAt:at};
      if(shared){
        const newDrift=events.find(e=>e.decisionId===d.id&&e.type==='DRIFT');
        next.reviewEpisodeId=assumptions.every(a=>a.status==='HOLDING')?null:(d.reviewEpisodeId??newDrift?.id??null);
      }
      return next;
    });
    if(state.events.length+events.length>500) fail('LIMIT','Development event history limit reached.');
    return {decisions,events:[...state.events,...events],newEvents:events};
  }
  async function create(actor,payload) {
    const reader=cachedReader(), before=await load(actor,reader);
    const d=await draft(actor,payload,before,reader);
    const next=await evaluate({...before,decisions:[...before.decisions,d]},reader);
    const saved=await store.save(actor,before,next);
    return locate(saved,d.id);
  }
  async function check(actor,id,trigger='MANUAL') {
    const reader=cachedReader(), before=await load(actor,reader); locate(before,id);
    if(!['MANUAL','JIRA_UPDATE','SCHEDULED_SCAN'].includes(trigger)) fail('INVALID_INPUT','Invalid trigger.');
    const next=await evaluate(before,reader,trigger); await store.save(actor,before,next);
    return next.newEvents; // full graph transitions, including downstream decisions
  }
  return {
    createDecision:create,
    async listDecisions(actor){return (await load(actor,cachedReader())).decisions;},
    async getDecision(actor,id){const state=await load(actor,cachedReader());return {...locate(state,id),driftEvents:state.events.filter(e=>e.decisionId===id)};},
    async getDecisionsForIssue(actor,issue){const reader=cachedReader(), m=await reader(ref(issue)), state=await load(actor,reader);return state.decisions.filter(d=>d.assumptions.some(a=>a.source.issueId===m.issueId));},
    checkDecision:check,
    async seedDemo(actor){
      const reader=cachedReader(), before=await load(actor,reader);
      if(before.decisions.length) return {created:false,count:before.decisions.length};
      const assumption=(description,expectedValue)=>({description,source:{product:'jira',field:'duedate',issueKey:'KAN-1'},operator:'<=',expectedValue,toleranceDays:14,weight:1});
      const launch=await draft(actor,{title:'Launch beta on Jan 10',assumptions:[assumption('Backend milestone is done by Jan 5','2027-01-05')]},before,reader);
      const staged={...before,decisions:[launch]};
      const marketing=await draft(actor,{title:'Start marketing campaign',dependsOn:[launch.id],assumptions:[assumption('Marketing readiness by Jan 20','2027-01-20')]},staged,reader);
      const next=await evaluate({...before,decisions:[launch,marketing]},reader);
      const saved=await store.save(actor,before,next);return {created:true,count:saved.decisions.length};
    }
  };
}
