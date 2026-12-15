import React, { useEffect, useState } from 'react';
import { Heading, Inline, Link, Spinner, Stack, Text } from '@forge/react';
import { getDecisionContext } from './decision-api';

// Shows Jira issues that Teamwork Graph links to the decision's source issue.
// This is extra context only: it never changes the decision status.
export const GraphContext = ({ decisionId }) => {
  const [context, setContext] = useState(null); // null = still loading

  useEffect(() => {
    getDecisionContext(decisionId)
      .then(setContext)
      // A Graph problem must not hide the rest of the decision details.
      .catch(() => setContext({ status: 'UNAVAILABLE' }));
  }, [decisionId]);

  const renderContent = () => {
    if (!context) {
      return <Spinner label="Loading Teamwork Graph context" />;
    }

    // "Unavailable" is not the same as "no related issues", so say it clearly.
    if (context.status !== 'AVAILABLE') {
      return <Text>Teamwork Graph context is currently unavailable.</Text>;
    }

    if (context.relatedIssueKeys.length === 0) {
      return <Text>No related issues found for {context.issueKey}.</Text>;
    }

    return (
      <Stack space="space.050">
        <Text>Issues related to {context.issueKey}:</Text>
        <Inline space="space.150" shouldWrap>
          {context.relatedIssueKeys.map((key) => (
            <Link key={key} href={`/browse/${key}`} openNewTab>
              {key}
            </Link>
          ))}
        </Inline>
        {context.hasMore && <Text>More related issues exist in Jira.</Text>}
      </Stack>
    );
  };

  return (
    <Stack space="space.100">
      <Heading size="small">Teamwork Graph context</Heading>
      {renderContent()}
    </Stack>
  );
};