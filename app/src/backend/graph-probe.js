import api, { route } from '@forge/api';

const QUERY = `
query DecisionDrift_GetMilestoneContext($id: ID!) {
    objects(ids: [$id]) {
        id
        data {
            __typename
            ... on JiraWorkItem {
                id
                issueId
                key
                dueAt
            }
        }
    }
    jiraWorkItemHierarchy(id: $id, first: 25) {
        edges {
            node {
                ... on JiraWorkItem {
                    id
                    key
                }
            }
        }
        pageInfo {
            hasNextPage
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
            .requestTeamworkGraph(QUERY, { id: ari }, "DecisionDrift_GetMilestoneContext");

        const body = await response.json();

        if (body.errors?.length) {
            const errors = body.errors.map(e => ({
                code: e.extensions?.code ?? 'UNKNOWN',
                message: String(e.message ?? '')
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

        const item = objects.find(
            x => x?.id === ari
        )?.data;

        if (!item) {
            return 'GRAPH: ITEM_NOT_AVAILABLE';
        }

        if (
            item.__typename !== 'JiraWorkItem' ||
            item.id !== ari ||
            item.key !== issue.key ||
            String(item.issueId) !== String(issue.id)
        ) {
            return 'GRAPH: IDENTITY_MISMATCH';
        }

        const hierarchy = body?.data?.jiraWorkItemHierarchy;

        if (
            !Array.isArray(hierarchy?.edges) ||
            typeof hierarchy?.pageInfo?.hasNextPage !== 'boolean'
        ) {
            return 'GRAPH: HIERARCHY_UNAVAILABLE';
        }

        const related = [...new Set(
            hierarchy.edges
                .map(e => e?.node)
                .filter(n => n?.id !== ari &&
                    /^KAN-\d+$/.test(n?.key ?? ''))
                .map(n => n.key)
        )];

        const due = typeof item.dueAt === 'string'
            ? item.dueAt.slice(0, 10)
            : 'UNKNOWN';

        console.log(
            'DD_GRAPH_SUCCESS',
            'RELATED_COUNT',
            related.length
        );

        return [
            'GRAPH: PASS',
            `GRAPH_ISSUE: ${item.key}`,
            `GRAPH_DUE: ${due}`,
            `GRAPH_RELATED: ${related.length}`,
            `GRAPH_LINKS: ${related.join(', ') || 'NONE'}`,
            `GRAPH_MORE: ${hierarchy.pageInfo.hasNextPage}`
        ].join(' | ');

    } catch (error) {
        console.warn(
            'DD_GRAPH_FAILURE',
            error?.name ?? 'UNKNOWN'
        );

        return 'GRAPH: UNAVAILABLE';
    }
}