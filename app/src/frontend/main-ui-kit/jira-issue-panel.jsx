import React from 'react';
import ForgeReconciler, {
  EmptyState,
  Inline,
  Lozenge,
  Stack,
  Strong,
  Text,
  useProductContext,
} from '@forge/react';
import { MOCK_DECISIONS } from './mock-decisions';

// Maps a decision status (from the data contract) to a Lozenge colour.
const STATUS_APPEARANCE = {
  VALID: 'success', // green
  DRIFTED: 'removed', // red
  AT_RISK: 'moved', // yellow
  UNKNOWN: 'default', // grey: Jira has no due date to compare
};

// Temporary stand-in for the future `getDecisionsForIssue` resolver.
// Returns every decision that has at least one assumption using this issue.
const getDecisionsForIssue = (issueKey) =>
  MOCK_DECISIONS.filter((decision) =>
    decision.assumptions.some((a) => a.source.issueKey === issueKey)
  );

const App = () => {
  // Forge tells us which Jira issue the panel is opened on.
  const context = useProductContext();
  if (!context) {
    return <Text>Loading...</Text>;
  }

  const issueKey = context.extension.issue.key;
  const decisions = getDecisionsForIssue(issueKey);

  if (decisions.length === 0) {
    return (
      <EmptyState
        header="No related decisions"
        description={`No decision depends on ${issueKey} yet.`}
      />
    );
  }

  return (
    <Stack space="space.200">
      {decisions.map((decision) => (
        <Stack key={decision.id} space="space.050">
          <Inline space="space.100" alignBlock="center">
            <Text>
              <Strong>{decision.title}</Strong>
            </Text>
            <Lozenge appearance={STATUS_APPEARANCE[decision.status]}>
              {decision.status}
            </Lozenge>
          </Inline>
          {decision.assumptions
            .filter((a) => a.source.issueKey === issueKey)
            .map((a) => (
              <Text key={a.id}>
                {a.description}: expected {a.source.field} {a.operator}{' '}
                {a.expectedValue}, now {a.lastObservedValue}
              </Text>
            ))}
        </Stack>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);