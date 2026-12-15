import {userService as service} from './project-runtime.js';
import {createAuditor} from './auditor.js';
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

export async function listRisk(payload,context){console.info('DD_RELEASE_ROVO_V2','listRisk');try{return await auditor.list(payload,normalizeRovoContext(context));}catch(e){console.warn('DD_ROVO_FAILURE',{principalPresent:!!context?.principal?.accountId,directPresent:!!context?.accountId,code:['UNAUTHORIZED','SOURCE_INACCESSIBLE','SOURCE_UNAVAILABLE'].includes(e?.code)?e.code:'OTHER'});return {ok:false,error:'Unable to read authorized decision records.'};}}
export async function explainDecision(payload,context){console.info('DD_RELEASE_ROVO_V2','explainDecision');try{return await auditor.explain(payload,normalizeRovoContext(context));}catch(e){console.warn('DD_ROVO_FAILURE',{principalPresent:!!context?.principal?.accountId,directPresent:!!context?.accountId,code:['UNAUTHORIZED','SOURCE_INACCESSIBLE','SOURCE_UNAVAILABLE'].includes(e?.code)?e.code:'OTHER'});return {ok:false,error:'Unable to read authorized decision records.'};}}
