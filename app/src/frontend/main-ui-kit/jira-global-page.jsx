import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  ButtonGroup,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  LoadingButton,
  Lozenge,
  ModalTransition,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { CreateDecisionForm } from './create-decision-form';
import { checkDecision, createDecision, listDecisions } from './decision-api';
import { DecisionDetails } from './decision-details';
import { STATUSES, STATUS_APPEARANCE, formatHealth } from './decision-status';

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
    { key: 'health', content: 'Health' },
    { key: 'assumptions', content: 'Broken assumptions' },
    { key: 'dependsOn', content: 'Depends on' },
    { key: 'details', content: '' },
  ],
};

// Table rows: one row per decision, cells in the same order as the header.
const buildRows = (decisions, onSelect) =>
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
        { key: 'health', content: formatHealth(decision.healthScore) },
        {
          key: 'assumptions',
          content: `${brokenCount} / ${decision.assumptions.length}`,
        },
        { key: 'dependsOn', content: titlesFor(decision.dependsOn, decisions) },
        {
          key: 'details',
          content: (
            <Button spacing="compact" onClick={() => onSelect(decision.id)}>
              Details
            </Button>
          ),
        },
      ],
    };
  });

const App = () => {
  const [decisions, setDecisions] = useState(null); // null = not loaded yet
  const [error, setError] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null); // decision shown in details

  // Reads the stored decisions from the backend.
  const loadDecisions = async () => {
    try {
      setDecisions(await listDecisions());
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  };

  // Runs once, when the page opens.
  useEffect(() => {
    loadDecisions();
  }, []);

  // Asks the backend to read Jira again, then shows the new result.
  const handleCheck = async () => {
    setIsChecking(true);
    try {
      // One check evaluates a whole project, so check one decision per project.
      const idByProject = new Map(decisions.map((d) => [d.projectId, d.id]));
      await Promise.all([...idByProject.values()].map(checkDecision));
      await loadDecisions();
    } catch (e) {
      // Reload first: the user may have lost access to some decisions.
      await loadDecisions();
      setError(e.message);
    } finally {
      setIsChecking(false);
    }
  };

  // If this fails, the form catches the error and stays open.
  const handleCreate = async (payload) => {
    await createDecision(payload);
    setIsFormOpen(false);
    await loadDecisions();
  };

  const errorMessage = error && (
    <SectionMessage appearance="error" title="Something went wrong">
      <Text>{error}</Text>
      <Button onClick={loadDecisions}>Reload decisions</Button>
    </SectionMessage>
  );

  if (!decisions) {
    return errorMessage || <Spinner label="Loading decisions" />;
  }

  const counts = countByStatus(decisions);

  return (
    <Stack space="space.300">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="large">Decision health</Heading>
        <ButtonGroup>
          <LoadingButton
            onClick={handleCheck}
            isLoading={isChecking}
            isDisabled={decisions.length === 0}
          >
            Check now
          </LoadingButton>
          <Button appearance="primary" onClick={() => setIsFormOpen(true)}>
            Create decision
          </Button>
        </ButtonGroup>
      </Inline>

      {errorMessage}

      {/* Summary: one coloured label + count per status */}
      <Inline space="space.300">
        {STATUSES.map((status) => (
          <Inline key={status} space="space.075" alignBlock="center">
            <Lozenge appearance={STATUS_APPEARANCE[status]}>{status}</Lozenge>
            <Text>{counts[status]}</Text>
          </Inline>
        ))}
      </Inline>

      {decisions.length === 0 ? (
        <EmptyState
          header="No decisions yet"
          description="Create a decision to start tracking its assumptions."
        />
      ) : (
        <DynamicTable
          caption="All decisions"
          head={head}
          rows={buildRows(decisions, setSelectedId)}
        />
      )}

      <ModalTransition>
        {isFormOpen && (
          <CreateDecisionForm
            decisions={decisions}
            onCreate={handleCreate}
            onClose={() => setIsFormOpen(false)}
          />
        )}
      </ModalTransition>

      <ModalTransition>
        {selectedId && (
          <DecisionDetails
            decisionId={selectedId}
            decisions={decisions}
            onClose={() => setSelectedId(null)}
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