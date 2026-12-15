// DEV ONLY: opt-in, one owner's synthetic KAN-1 workspace.
export const SOURCE = 'KAN-1';
export function isDemoGraph(ds) {
  if (!Array.isArray(ds) || ds.length !== 2) return false;
  const [a,b] = ds;
  return a.title === 'Launch beta on Jan 10' && b.title === 'Start marketing campaign' &&
    a.dependsOn.length === 0 && b.dependsOn.length === 1 && b.dependsOn[0] === a.id &&
    [a,b].every((d,i)=>d.assumptions.length===1 && d.assumptions[0].source.issueKey===SOURCE &&
      d.assumptions[0].operator==='<=' && d.assumptions[0].expectedValue===['2027-01-05','2027-01-20'][i]);
}
export function acceptsEvent(event, owner) {
  return typeof owner==='string' && owner.length>0 && event?.eventType==='avi:jira:updated:issue' &&
    event.selfGenerated!==true && event.issue?.key===SOURCE && event.atlassianId===owner;
}
export function activeEpisode(detail) {
  const a=detail.assumptions?.[0];
  if(detail.status!=='DRIFTED'||a?.status!=='BROKEN') return null;
  // Keep the first drift after the last explicit recovery, even across UNKNOWN observations.
  let active=null;
  for(const e of detail.driftEvents??[]) {
    if(e.assumptionId!==a.id) continue;
    if(e.type==='RECOVERED') active=null;
    if(e.type==='DRIFT'&&!active) active=e;
  }
  return active;
}
export async function monitor({event,owner,service,ledger,createReview}) {
  if(!acceptsEvent(event,owner)) return {status:'IGNORED'};
  const before=await service.listDecisions(owner);
  if(!isDemoGraph(before)) return {status:'NOT_ENROLLED'};
  await service.checkDecision(owner,before[0].id,'JIRA_UPDATE');
  const detail=await service.getDecision(owner,before[0].id);
  const episode=activeEpisode(detail);
  if(!episode) return {status:detail.status};
  const reservation=await ledger.reserve(episode.id);
  if(!reservation.claimed) return {status:reservation.status,key:reservation.key??null};
  // No repeat POST after reservation, even when an HTTP response or SQL write is lost.
  try {
    const result=await createReview({episodeId:episode.id,sourceId:detail.assumptions[0].source.issueId});
    await ledger.finish(episode.id,reservation.token,result.status,result.key??null);
    return result;
  } catch {
    try {await ledger.finish(episode.id,reservation.token,'UNCERTAIN',null);} catch {/* reserved row still blocks retries */}
    return {status:'UNCERTAIN'};
  }
}
