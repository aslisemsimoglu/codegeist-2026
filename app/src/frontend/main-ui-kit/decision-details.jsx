import React, { useEffect, useState } from 'react';
import {
  Button,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { getDecision } from './decision-api';
import { STATUS_APPEARANCE, formatHealth } from './decision-status';
import { GraphContext } from './graph-context';

// Assumption states use the same colours as decision states.
const ASSUMPTION_APPEARANCE = {
  HOLDING: 'success',
  BROKEN: 'removed',
  UNKNOWN: 'default',
};

// Human-readable text for the backend's event and trigger codes.
const EVENT_LABEL = {
  DRIFT: 'Drift detected',
  RISK_PROPAGATED: 'Risk propagated',
  RECOVERED: 'Recovered',
};

const TRIGGER_LABEL = {
  MANUAL: 'Manual check',
  JIRA_UPDATE: 'Jira update',
  SCHEDULED_SCAN: 'Scheduled scan',
};

// "2026-12-15T15:30:00.000Z" -> "2026-12-15 15:30 UTC"
const formatTime = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

const assumptionHead = {
  cells: [
    { key: 'description', content: 'Assumption' },
    { key: 'source', content: 'Jira issue' },
    { key: 'expected', content: 'Expected due date' },
    { key: 'observed', content: 'Last checked value' },
    { key: 'status', content: 'Status' },
  ],
};

const buildAssumptionRows = (assumptions) =>
  assumptions.map((a) => ({
    key: a.id,
    cells: [
      { key: 'description', content: a.description },
      {
        key: 'source',
        content: (
          <Link href={`/browse/${a.source.issueKey}`} openNewTab>
            {a.source.issueKey}
          </Link>
        ),
      },
      { key: 'expected', content: `${a.operator} ${a.expectedValue}` },
      { key: 'observed', content: a.lastObservedValue ?? 'Not set' },
      {
        key: 'status',
        content: (
          <Lozenge appearance={ASSUMPTION_APPEARANCE[a.status]}>
            {a.status}
          </Lozenge>
        ),
      },
    ],
  }));

const historyHead = {
  cells: [
    { key: 'time', content: 'Time' },
    { key: 'event', content: 'Event' },
    { key: 'reason', content: 'Reason' },
    { key: 'trigger', content: 'Trigger' },
  ],
};

// Explains an event: either another decision caused it, or a Jira value did.
const describeEvent = (event, titleOf) => {
  if (event.propagatedFromDecisionId) {
    return `Upstream decision: ${titleOf(event.propagatedFromDecisionId)}`;
  }
  return `Expected ${event.expectedValue}, found ${
    event.observedValue ?? 'no due date'
  }`;
};

// Newest event first. The backend stores the oldest first.
const buildHistoryRows = (events, titleOf) =>
  [...events].reverse().map((event) => ({
    key: event.id,
    cells: [
      { key: 'time', content: formatTime(event.detectedAt) },
      { key: 'event', content: EVENT_LABEL[event.type] ?? event.type },
      { key: 'reason', content: describeEvent(event, titleOf) },
      {
        key: 'trigger',
        content: TRIGGER_LABEL[event.trigger] ?? event.trigger,
      },
    ],
  }));

export const DecisionDetails = ({ decisionId, decisions, onClose }) => {
  const [decision, setDecision] = useState(null); // null = still loading
  const [error, setError] = useState(null);

  useEffect(() => {
    getDecision(decisionId)
      .then(setDecision)
      .catch((e) => setError(e.message));
  }, [decisionId]);

  // Turns a decision ID into its title.
  const titleOf = (id) => decisions.find((d) => d.id === id)?.title ?? id;

  return (
    <Modal onClose={onClose} width="x-large">
      <ModalHeader>
        <ModalTitle>{titleOf(decisionId)}</ModalTitle>
      </ModalHeader>

      <ModalBody>
        {error && (
          <SectionMessage appearance="error" title="Could not load decision">
            <Text>{error}</Text>
          </SectionMessage>
        )}

        {!decision && !error && <Spinner label="Loading decision" />}

        {decision && (
          <Stack space="space.300">
            <Inline space="space.100" alignBlock="center">
              <Lozenge appearance={STATUS_APPEARANCE[decision.status]}>
                {decision.status}
              </Lozenge>
              <Text>Health: {formatHealth(decision.healthScore)}</Text>
            </Inline>

            {decision.description && <Text>{decision.description}</Text>}

            {decision.riskSources.length > 0 && (
              <SectionMessage appearance="warning" title="Upstream risk">
                <Text>
                  Affected by: {decision.riskSources.map(titleOf).join(', ')}
                </Text>
              </SectionMessage>
            )}

            {decision.reviewIssueKey && (
              <Text>
                Review task:{' '}
                <Link href={`/browse/${decision.reviewIssueKey}`} openNewTab>
                  {decision.reviewIssueKey}
                </Link>
              </Text>
            )}

            <Stack space="space.100">
              <Heading size="small">Assumptions</Heading>
              <DynamicTable
                head={assumptionHead}
                rows={buildAssumptionRows(decision.assumptions)}
              />
            </Stack>
            
            <GraphContext decisionId={decisionId} />

            <Stack space="space.100">
              <Heading size="small">History</Heading>
              {decision.driftEvents.length === 0 ? (
                <Text>No drift has been detected yet.</Text>
              ) : (
                <DynamicTable
                  head={historyHead}
                  rows={buildHistoryRows(decision.driftEvents, titleOf)}
                  rowsPerPage={10}
                />
              )}
            </Stack>
          </Stack>
        )}
      </ModalBody>

      <ModalFooter>
        <Button onClick={onClose}>Close</Button>
      </ModalFooter>
    </Modal>
  );
};