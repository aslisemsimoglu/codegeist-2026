import { evaluateDueDate } from './drift.ts';

export type MeasurementReason = 'OBSERVED' | 'MISSING_DUE_DATE' | 'INVALID_RESPONSE' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'RATE_LIMITED' | 'UPSTREAM_ERROR';
export interface JiraIssueResponse { status: number; json(): Promise<unknown> }
/** Supply a trusted Jira client; the transport owns authorization and URL construction. */
export type JiraIssueTransport = (issueRef: string) => Promise<JiraIssueResponse>;
export interface JiraMeasurement {
  issueRef: string;
  issueId: string | null;
  issueKey: string | null;
  observedValue: string | null;
  reason: MeasurementReason;
}
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
export function isIssueRef(ref: string): boolean {
  return /^(?:[0-9]{1,32}|[A-Za-z][A-Za-z0-9_]{0,99}-[0-9]{1,32})$/.test(ref);
}
export function createDueDateReader(transport: JiraIssueTransport) {
  return async (issueRef: string): Promise<JiraMeasurement> => {
    if (!isIssueRef(issueRef)) throw new Error('Invalid Jira issue reference.');
    const empty = (reason: MeasurementReason): JiraMeasurement => ({ issueRef, issueId: null, issueKey: null, observedValue: null, reason });
    try {
      const response = await transport(issueRef);
      if (response.status === 401 || response.status === 403) return empty('UNAUTHORIZED');
      if (response.status === 404) return empty('NOT_FOUND');
      if (response.status === 429) return empty('RATE_LIMITED');
      if (response.status !== 200) return empty('UPSTREAM_ERROR');
      let body: Record<string, unknown> | null;
      try { body = record(await response.json()); } catch { return empty('INVALID_RESPONSE'); }
      const fields = record(body?.fields);
      if (!body || !fields || typeof body.id !== 'string' || !/^\d+$/.test(body.id) || typeof body.key !== 'string' || !isIssueRef(body.key)) return empty('INVALID_RESPONSE');
      // Stable ID and returned key must correspond to the requested issue (allow a renamed key when addressed by ID).
      if (issueRef !== body.id && issueRef.toUpperCase() !== body.key.toUpperCase()) return empty('INVALID_RESPONSE');
      const result = { issueRef, issueId: body.id, issueKey: body.key };
      if (fields.duedate === null) return { ...result, observedValue: null, reason: 'MISSING_DUE_DATE' };
      if (typeof fields.duedate !== 'string' || evaluateDueDate({ expectedValue: '2000-01-01', operator: '==', toleranceDays: 1 }, fields.duedate).status === 'UNKNOWN') return { ...result, observedValue: null, reason: 'INVALID_RESPONSE' };
      return { ...result, observedValue: fields.duedate, reason: 'OBSERVED' };
    } catch { return empty('UPSTREAM_ERROR'); }
  };
}
