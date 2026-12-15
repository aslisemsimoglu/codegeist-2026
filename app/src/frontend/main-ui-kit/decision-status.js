// Status order used in the dashboard summary.
export const STATUSES = ['VALID', 'DRIFTED', 'AT_RISK', 'UNKNOWN'];

// Maps a decision status (from the data contract) to a Lozenge colour.
export const STATUS_APPEARANCE = {
  VALID: 'success', // green
  DRIFTED: 'removed', // red
  AT_RISK: 'moved', // yellow
  UNKNOWN: 'default', // grey: Jira has no due date to compare
};