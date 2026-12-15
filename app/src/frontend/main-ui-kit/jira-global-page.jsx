import React from 'react';
import ForgeReconciler, {
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  Stack,
  Text,
} from '@forge/react';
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

// Counts decisions per status, e.g. { VALID: 1, DRIFTED: 1, AT_RISK: 1, UNKNOWN: 1 }.
const countByStatus = (decisions) => {
  const counts = {};
  STATUSES.forEach((status) => {
    counts[status] = decisions.filter((d) => d.status === status).length;
  });
  return counts;
};

// Turns a list of decision IDs into readable titles for the "Depends on" column.
const titlesFor = (ids) => {
  if (ids.length === 0) {
    return '-';
  }
  return ids
    .map((id) => {
      const found = MOCK_DECISIONS.find((d) => d.id === id);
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
const rows = MOCK_DECISIONS.map((decision) => {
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
      { key: 'dependsOn', content: titlesFor(decision.dependsOn) },
    ],
  };
});

const App = () => {
  const counts = countByStatus(MOCK_DECISIONS);

  return (
    <Stack space="space.300">
      <Heading size="large">Decision health</Heading>

      {/* Summary: one coloured label + count per status */}
      <Inline space="space.300">
        {STATUSES.map((status) => (
          <Inline key={status} space="space.075" alignBlock="center">
            <Lozenge appearance={STATUS_APPEARANCE[status]}>{status}</Lozenge>
            <Text>{counts[status]}</Text>
          </Inline>
        ))}
      </Inline>

      <DynamicTable caption="All decisions" head={head} rows={rows} />
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);