import { monitorStatus } from './backend/monitor-runtime.js';
import { graphProbe } from './backend/graph-probe.js';
import {
    registerDecisionResolvers,
    runDecisionWorkspaceProbe
} from './backend/decision-runtime.js';

import { migrationRunner } from '@forge/sql';
import { PROBE_DDL, runPersistenceProbe } from './backend/persistence-probe.js';

const probeMigrations = migrationRunner.enqueue(
    'dd_runtime_probe_v1_create',
    PROBE_DDL
);

import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import sql from '@forge/sql';
import { createDueDateReader } from './generated/core/jira-measurement.js';
import { evaluateBatch } from './generated/core/evaluation-batch.js';

const resolver = new Resolver();

resolver.define('getText', async ({ context }) => {
    if (!context?.accountId) {
        return 'BACKEND_PROBE: AUTHENTICATION_REQUIRED';
    }

    const output = [];
    const ref = 'KAN-1';

    // User-scoped read: preserve Jira permission boundaries.
    const response = await api.asUser().requestJira(
        route`/rest/api/3/issue/${ref}?fields=duedate`,
        { headers: { Accept: 'application/json' } }
    );

    const reader = createDueDateReader(async () => response);
    const measurement = await reader(ref);

    output.push(`JIRA_USER: ${measurement.reason}`);

    if (measurement.reason === 'OBSERVED') {
        output.push(`DUE_DATE: ${measurement.observedValue}`);

        const decisions = [
            {
                id: 'launch',
                dependsOn: [],
                assumptions: [{
                    id: 'launch-date',
                    issueRef: ref,
                    expectedValue: '2027-01-05',
                    operator: '<=',
                    toleranceDays: 14,
                    weight: 1
                }]
            },
            {
                id: 'marketing',
                dependsOn: ['launch'],
                assumptions: [{
                    id: 'marketing-date',
                    issueRef: ref,
                    expectedValue: '2027-01-20',
                    operator: '<=',
                    toleranceDays: 14,
                    weight: 1
                }]
            }
        ];

        const results = await evaluateBatch(
            decisions,
            async () => measurement
        );

        for (const decision of results) {
            output.push(
                `${decision.id.toUpperCase()}: ` +
                `${decision.status} | HEALTH: ${decision.healthScore}`
            );
        }

        // Confirm app-level access without exposing app-only data.
        const appReader = createDueDateReader(issueRef =>
            api.asApp().requestJira(
                route`/rest/api/3/issue/${issueRef}?fields=duedate`,
                { headers: { Accept: 'application/json' } }
            )
        );

        const appMeasurement = await appReader(ref);

        output.push(`JIRA_APP: ${appMeasurement.reason}`);

        try {
            const persisted = await runPersistenceProbe({
                sql,
                migrate: () => probeMigrations.run(),
                accountId: context.accountId,
                measurement,
                results
            });

            output.push('SQL_PERSISTENCE: PASS');
            output.push(`SQL_PREVIOUS: ${persisted.previous}`);
            output.push(`SQL_SAVED_HEALTH: ${persisted.health}`);

            try {
                const workspace = await runDecisionWorkspaceProbe(context);
                output.push(workspace);
                output.push(await monitorStatus(context));
                output.push(await graphProbe(context));
            } catch (error) {
                output.push('WORKSPACE: FAIL');
                console.error('DD_WORKSPACE_PROBE_FAILED');
            }
        } catch {
            output.push('SQL_PERSISTENCE: FAIL');
            console.error('DD_PERSISTENCE_PROBE_FAILED');
        }
    } else {
        output.push('EVALUATION: SKIPPED');
    }

    // Read-only SQL connectivity test.
    try {
        const result = await sql
            .prepare('SELECT 1 AS probe_ok')
            .execute();

        const ok =
            Array.isArray(result.rows) &&
            Number(result.rows[0]?.probe_ok) === 1;

        output.push(`FORGE_SQL: ${ok ? 'PASS' : 'FAIL'}`);
    } catch {
        output.push('FORGE_SQL: FAIL');
        console.error('DD_SQL_PROBE_FAILED');
    }

    return output.join(' | ');
});

registerDecisionResolvers(resolver);

export const handler = resolver.getDefinitions();