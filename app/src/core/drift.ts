export type ComparisonOperator = '<=' | '>=' | '==' | '!=';
export type AssumptionState = 'HOLDING' | 'BROKEN' | 'UNKNOWN';

export interface DueDateRule {
  expectedValue: string;
  operator: ComparisonOperator;
  toleranceDays: number;
}

export interface Evaluation {
  status: AssumptionState;
  violationDays: number | null;
  driftScore: number | null;
}

const DAY_MS = 86_400_000;

function dateDay(value: string | null): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) return null;
  if (new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
  return timestamp / DAY_MS;
}

export function evaluateDueDate(rule: DueDateRule, observedValue: string | null): Evaluation {
  const target = dateDay(rule.expectedValue);
  if (target === null) throw new Error('Expected date must be a valid YYYY-MM-DD date.');
  if (!Number.isFinite(rule.toleranceDays) || rule.toleranceDays <= 0) {
    throw new Error('Tolerance must be positive and finite.');
  }
  if (!['<=', '>=', '==', '!='].includes(rule.operator)) throw new Error('Unsupported comparison operator.');
  const observed = dateDay(observedValue);
  if (observed === null) return { status: 'UNKNOWN', violationDays: null, driftScore: null };
  const delta = observed - target;
  if (rule.operator === '!=') {
    return delta === 0
      ? { status: 'BROKEN', violationDays: null, driftScore: 1 }
      : { status: 'HOLDING', violationDays: null, driftScore: 0 };
  }
  const violation = rule.operator === '<=' ? Math.max(0, delta)
    : rule.operator === '>=' ? Math.max(0, -delta) : Math.abs(delta);
  return {
    status: violation > 0 ? 'BROKEN' : 'HOLDING',
    violationDays: violation,
    driftScore: Math.min(1, violation / rule.toleranceDays),
  };
}

export interface WeightedMeasurement {
  weight: number;
  driftScore: number | null;
}

/** Direct-assumption health only; propagated risk is a separate decision state. */
export function decisionHealth(measurements: readonly WeightedMeasurement[]): number | null {
  let maxWeight = 0;
  for (const measurement of measurements) {
    if (!Number.isFinite(measurement.weight) || measurement.weight <= 0) throw new Error('Invalid weight.');
    if (measurement.driftScore !== null && (!Number.isFinite(measurement.driftScore) || measurement.driftScore < 0 || measurement.driftScore > 1)) {
      throw new Error('Invalid drift score.');
    }
    maxWeight = Math.max(maxWeight, measurement.weight);
  }
  if (measurements.length === 0 || measurements.some(m => m.driftScore === null)) return null;
  let total = 0;
  let weighted = 0;
  for (const { weight, driftScore } of measurements) {
    const scaledWeight = weight / maxWeight;
    total += scaledWeight;
    weighted += scaledWeight * (driftScore as number);
  }
  return Math.max(0, Math.min(100, 100 * (1 - weighted / total)));
}
