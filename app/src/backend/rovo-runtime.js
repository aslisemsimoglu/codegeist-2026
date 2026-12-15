import api,{route} from '@forge/api';
import sql,{migrationRunner} from '@forge/sql';
import {createDueDateReader} from '../generated/core/jira-measurement.js';
import {createDecisionStore,DEV_DDL} from './decision-store.js';
import {createDecisionService} from './decision-service.js';
import {createAuditor} from './auditor.js';
const migrations=migrationRunner.enqueue('dd_decision_workspace_dev_v1_create',DEV_DDL);
const service=createDecisionService({store:createDecisionStore(sql,()=>migrations.run()),read:createDueDateReader(ref=>api.asUser().requestJira(route`/rest/api/3/issue/${ref}?fields=duedate`,{headers:{Accept:'application/json'}}))});
const auditor=createAuditor(service);

function normalizeRovoContext(context) {
    const direct = context?.accountId;
    const principal = context?.principal?.accountId;

    if (direct && principal && direct !== principal) {
        throw Error('Rovo identity mismatch');
    }

    const accountId = principal ?? direct;

    if (typeof accountId !== 'string' || !accountId) {
        throw Error('Rovo identity unavailable');
    }

    return { accountId };
}

export async function listRisk(payload,context){try{return await auditor.list(payload,normalizeRovoContext(context));}catch(e){console.warn('DD_ROVO_FAILURE',{principalPresent:!!context?.principal?.accountId,directPresent:!!context?.accountId,code:['UNAUTHORIZED','SOURCE_INACCESSIBLE','SOURCE_UNAVAILABLE'].includes(e?.code)?e.code:'OTHER'});return {ok:false,error:'Unable to read authorized decision records.'};}}
export async function explainDecision(payload,context){try{return await auditor.explain(payload,normalizeRovoContext(context));}catch(e){console.warn('DD_ROVO_FAILURE',{principalPresent:!!context?.principal?.accountId,directPresent:!!context?.accountId,code:['UNAUTHORIZED','SOURCE_INACCESSIBLE','SOURCE_UNAVAILABLE'].includes(e?.code)?e.code:'OTHER'});return {ok:false,error:'Unable to read authorized decision records.'};}}
