import api, { route } from '@forge/api';

const QUERY = `
query DecisionDriftMilestone($ids: [ID!]!) {
    objects(ids: $ids) {
        id
        data {
            __typename
            ... on JiraWorkItem {
                id
                issueId
                key
                summary
                dueAt
            }
        }
    }
}
`;

export async function graphProbe(context) {
    if (!context?.accountId || !context?.cloudId) {
        return 'GRAPH: CONTEXT_UNAVAILABLE';
    }

    try {
        const jira = await api.asUser().requestJira(
            route`/rest/api/3/issue/KAN-1?fields=duedate`
        );

        if (!jira.ok) {
            return `GRAPH: JIRA_HTTP_${jira.status}`;
        }

        const issue = await jira.json();

        if (
            issue.key !== 'KAN-1' ||
            !/^\d+$/.test(String(issue.id))
        ) {
            return 'GRAPH: INVALID_ISSUE';
        }

        const ari =
            `ari:cloud:jira:${context.cloudId}:issue/${issue.id}`;

        const response = await api.asUser()
            .requestTeamworkGraph(QUERY, {
                ids: [ari]
            });

        const body = await response.json();

        if (body.errors?.length) {
            const errors = body.errors.map(error => ({
                code: error.extensions?.code ?? 'UNKNOWN',
                message: String(error.message ?? '')
                    .replace(/ari:[^\s"']+/g, '[ARI]')
                    .slice(0, 250)
            }));

            console.warn(
                'DD_GRAPH_ERRORS',
                JSON.stringify(errors)
            );

            return 'GRAPH: QUERY_ERROR';
        }

        if (!response.ok) {
            return `GRAPH: HTTP_${response.status}`;
        }

        const objects = body?.data?.objects;

        if (!Array.isArray(objects)) {
            return 'GRAPH: INVALID_RESPONSE';
        }

        const object = objects.find(
            entry => entry?.id === ari
        );

        if (!object?.data) {
            return 'GRAPH: ITEM_NOT_AVAILABLE';
        }

        const item = object.data;

        if (
            item.__typename !== 'JiraWorkItem' ||
            item.key !== issue.key ||
            String(item.issueId) !== String(issue.id)
        ) {
            return 'GRAPH: IDENTITY_MISMATCH';
        }

        const due = typeof item.dueAt === 'string'
            ? item.dueAt.slice(0, 10)
            : 'UNKNOWN';

        console.log('DD_GRAPH_SUCCESS', item.key);

        return [
            'GRAPH: PASS',
            `GRAPH_ISSUE: ${item.key}`,
            `GRAPH_DUE: ${due}`
        ].join(' | ');

    } catch (error) {
        console.warn(
            'DD_GRAPH_FAILURE',
            error?.name ?? 'UNKNOWN'
        );

        return 'GRAPH: UNAVAILABLE';
    }
}