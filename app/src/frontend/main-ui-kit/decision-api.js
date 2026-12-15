import { invoke } from '@forge/bridge';

// Calls a backend resolver. Every resolver answers with
// { ok: true, data } or { ok: false, error: { code, message } }.
// Returns `data`, or throws an Error whose message can be shown to the user.
const callResolver = async (name, payload) => {
  const response = await invoke(name, payload);
  if (!response?.ok) {
    throw new Error(response?.error?.message ?? 'The request failed.');
  }
  return response.data;
};

export const listDecisions = () => callResolver('listDecisions');

// One decision, including its assumptions and drift history.
export const getDecision = (id) => callResolver('getDecision', { id });

// Related Jira issues from Teamwork Graph. Data status: AVAILABLE or UNAVAILABLE.
export const getDecisionContext = (id) =>
  callResolver('getDecisionContext', { id });

export const getDecisionsForIssue = (issueKey) =>
  callResolver('getDecisionsForIssue', { issueKey });

export const createDecision = (payload) =>
  callResolver('createDecision', payload);

// Reads Jira again and re-evaluates every decision in the same project.
export const checkDecision = (id) => callResolver('checkDecision', { id });