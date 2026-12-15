import React, { useState } from 'react';
import ForgeReconciler, {
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  ModalTransition,
  Stack,
  Text,
} from '@forge/react';
import { CreateDecisionForm } from './create-decision-form';
import { MOCK_DECISIONS } from './mock-decisions';

// Status order used in the summary row.
const STATUSES = ['VALID', 'DRIFTED', 'AT_RISK', 'UNKNOWN'];

// Maps a decision status (from the data contract) to a Lozenge colour.
const STATUS_APPEARANCE = {
  VALID: 'success', // green
  DRIFTED: 'removed', // red
  AT_RISK: 'moved', // yellow
  UNKNOWN: 'default', // grey: Jira has no due date to compare
};

// Counts decisions per status, e.g. { VALID: 1, DRIFTED: 1, AT_RISK: 1, UNKNOWN: 0 }.
const countByStatus = (decisions) => {
  const counts = {};
  STATUSES.forEach((status) => {
    counts[status] = decisions.filter((d) => d.status === status).length;
  });
  return counts;
};

// Turns a list of decision IDs into readable titles for the "Depends on" column.
const titlesFor = (ids, decisions) => {
  if (ids.length === 0) {
    return '-';
  }
  return ids
    .map((id) => {
      const found = decisions.find((d) => d.id === id);
      return found ? found.title : id;
    })
    .join(', ');
};

// Table header: one cell per column.
const head = {
  cells: [
    { key: 'title', content: 'Decision' },
    { key: 'status', content: 'Status' },
    { key: 'assumptions', content: 'Broken assumptions' },
    { key: 'dependsOn', content: 'Depends on' },
  ],
};

// Table rows: one row per decision, cells in the same order as the header.
const buildRows = (decisions) =>
  decisions.map((decision) => {
    const brokenCount = decision.assumptions.filter(
      (a) => a.status === 'BROKEN'
    ).length;

    return {
      key: decision.id,
      cells: [
        { key: 'title', content: decision.title },
        {
          key: 'status',
          content: (
            <Lozenge appearance={STATUS_APPEARANCE[decision.status]}>
              {decision.status}
            </Lozenge>
          ),
        },
        {
          key: 'assumptions',
          content: `${brokenCount} / ${decision.assumptions.length}`,
        },
        { key: 'dependsOn', content: titlesFor(decision.dependsOn, decisions) },
      ],
    };
  });

// Temporary stand-in for the `createDecision` resolver.
// The real backend reads Jira and sets the status; the mock cannot, so it stays UNKNOWN.
const createMockDecision = (payload) => {
  const id = `dec-${Date.now()}`;
  return {
    ...payload,
    id,
    status: 'UNKNOWN',
    reviewIssueKey: null,
    assumptions: payload.assumptions.map((assumption, index) => ({
      ...assumption,
      id: `${id}-asm-${index + 1}`,
      lastObservedValue: null,
      status: 'UNKNOWN',
    })),
  };
};

const App = () => {
  const [decisions, setDecisions] = useState(MOCK_DECISIONS);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const counts = countByStatus(decisions);

  const closeForm = () => setIsFormOpen(false);

  const handleCreate = (payload) => {
    setDecisions((current) => [...current, createMockDecision(payload)]);
    closeForm();
  };

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="large">Decision health</Heading>
        <Button appearance="primary" onClick={() => setIsFormOpen(true)}>
          Create decision
        </Button>
      </Inline>

      {/* Summary: one coloured label + count per status */}
      <Inline space="space.300">
        {STATUSES.map((status) => (
          <Inline key={status} space="space.075" alignBlock="center">
            <Lozenge appearance={STATUS_APPEARANCE[status]}>{status}</Lozenge>
            <Text>{counts[status]}</Text>
          </Inline>
        ))}
      </Inline>

      <DynamicTable
        caption="All decisions"
        head={head}
        rows={buildRows(decisions)}
      />

      <ModalTransition>
        {isFormOpen && (
          <CreateDecisionForm
            decisions={decisions}
            onCreate={handleCreate}
            onClose={closeForm}
          />
        )}
      </ModalTransition>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);