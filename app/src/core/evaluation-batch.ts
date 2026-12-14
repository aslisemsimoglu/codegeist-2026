import { evaluateDueDate, decisionHealth } from './drift.ts';
import type { DueDateRule, Evaluation } from './drift.ts';
import { assessDecisions } from './propagation.ts';
import type { DecisionAssessment } from './propagation.ts';
import { isIssueRef } from './jira-measurement.ts';
import type { JiraMeasurement } from './jira-measurement.ts';

/** Internal input models; not public resolver DTOs or database entities. */
export interface BatchAssumption extends DueDateRule { id: string; issueRef: string; weight: number }
export interface BatchDecision { id: string; dependsOn: readonly string[]; assumptions: readonly BatchAssumption[] }
export interface AssumptionResult extends Evaluation { id: string; measurement: JiraMeasurement }
export interface DecisionResult extends DecisionAssessment { healthScore: number | null; assumptions: AssumptionResult[] }
export type DueDateReader = (issueRef: string) => Promise<JiraMeasurement>;

/** One bounded, read-only batch. The caller must authorize inputs and persist results separately. */
export async function evaluateBatch(decisions: readonly BatchDecision[], read: DueDateReader): Promise<DecisionResult[]> {
  if (decisions.length > 200) throw new Error('Batch decision limit exceeded.');
  const ids = new Set<string>();
  const refs = new Set<string>();
  assessDecisions(decisions.map(d => ({ id: d.id, dependsOn: d.dependsOn, assumptionStates: [] })));
  for (const d of decisions) {
    for (const a of d.assumptions) {
      if (!a.id || ids.has(a.id)) throw new Error('Missing or duplicate assumption ID.');
      ids.add(a.id);
      if (ids.size > 500) throw new Error('Batch assumption limit exceeded.');
      if (!isIssueRef(a.issueRef)) throw new Error('Invalid Jira issue reference.');
      refs.add(a.issueRef.toUpperCase());
      evaluateDueDate(a, null);
      decisionHealth([{ weight: a.weight, driftScore: null }]);
    }
  }
  if (refs.size > 25) throw new Error('Batch Jira read limit exceeded.');
  const cache = new Map<string, JiraMeasurement>();
  for (const ref of refs) {
    let measurement: JiraMeasurement;
    try { measurement = await read(ref); }
    catch { measurement = { issueRef: ref, issueId: null, issueKey: null, observedValue: null, reason: 'UPSTREAM_ERROR' }; }
    if (measurement.issueRef.toUpperCase() !== ref) throw new Error('Reader returned a different issue reference.');
    cache.set(ref, measurement);
  }
  const evaluated = decisions.map(d => ({ id: d.id, dependsOn: d.dependsOn, assumptions: d.assumptions.map(a => {
    const measurement = cache.get(a.issueRef.toUpperCase())!;
    return { id: a.id, measurement, ...evaluateDueDate(a, measurement.reason === 'OBSERVED' ? measurement.observedValue : null) };
  }) }));
  const states = assessDecisions(evaluated.map(d => ({ id: d.id, dependsOn: d.dependsOn, assumptionStates: d.assumptions.map(a => a.status) })));
  return states.map((state, i) => ({ ...state, assumptions: evaluated[i].assumptions, healthScore: decisionHealth(evaluated[i].assumptions.map((a, j) => ({ weight: decisions[i].assumptions[j].weight, driftScore: a.driftScore }))) }));
}
