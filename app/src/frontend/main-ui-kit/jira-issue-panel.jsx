import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  EmptyState,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Strong,
  Text,
  useProductContext,
} from '@forge/react';
import { getDecisionsForIssue } from './decision-api';
import { STATUS_APPEARANCE } from './decision-status';

const App = () => {
  // Forge tells us which Jira issue the panel is opened on.
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;

  const [decisions, setDecisions] = useState(null); // null = still loading
  const [error, setError] = useState(null);

  // Load the decisions as soon as the issue key is known.
  useEffect(() => {
    if (!issueKey) {
      return;
    }
    getDecisionsForIssue(issueKey)
      .then(setDecisions)
      .catch((e) => setError(e.message));
  }, [issueKey]);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load decisions">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  if (!decisions) {
    return <Spinner label="Loading decisions" />;
  }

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
                {a.expectedValue}, last checked value{' '}
                {a.lastObservedValue ?? 'not set'}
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