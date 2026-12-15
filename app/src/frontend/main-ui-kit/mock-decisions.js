// Mock data that follows docs/data-contract.md.
// The UI uses it until the real resolvers (Forge SQL) are ready.
export const MOCK_DECISIONS = [
  {
    id: 'dec-1',
    title: 'Launch beta on Jan 10',
    description: 'Beta launch depends on the backend milestone.',
    status: 'DRIFTED',
    dependsOn: [],
    reviewIssueKey: null,
    assumptions: [
      {
        id: 'asm-1',
        description: 'Backend milestone is done by Jan 5',
        source: { product: 'jira', issueKey: 'KAN-1', field: 'duedate' },
        operator: '<=',
        expectedValue: '2027-01-05',
        lastObservedValue: '2027-01-12',
        status: 'BROKEN',
      },
    ],
  },
  {
    id: 'dec-2',
    title: 'Hire two backend contractors',
    description: 'Only needed if the milestone is at risk.',
    status: 'VALID',
    dependsOn: [],
    reviewIssueKey: null,
    assumptions: [
      {
        id: 'asm-2',
        description: 'Backend milestone is done by Feb 1',
        source: { product: 'jira', issueKey: 'KAN-1', field: 'duedate' },
        operator: '<=',
        expectedValue: '2027-02-01',
        lastObservedValue: '2027-01-12',
        status: 'HOLDING',
      },
    ],
  },
  {
    id: 'dec-3',
    title: 'Start marketing campaign on Jan 15',
    description: 'Campaign starts after the beta launch.',
    status: 'AT_RISK',
    dependsOn: ['dec-1'],
    reviewIssueKey: null,
    assumptions: [
    {
        id: 'asm-3',
        description: 'Backend milestone is done by Jan 14',
        source: { product: 'jira', issueKey: 'KAN-1', field: 'duedate' },
        operator: '<=',
        expectedValue: '2027-01-14',
        lastObservedValue: '2027-01-12',
        status: 'HOLDING',
      },
    ],
  },
];
