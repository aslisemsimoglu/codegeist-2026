import type { AssumptionState } from './drift.ts';

export type DecisionState = 'VALID' | 'DRIFTED' | 'AT_RISK' | 'UNKNOWN';

export interface DecisionNode {
  id: string;
  /** IDs of upstream decisions this decision depends on. */
  dependsOn: readonly string[];
  assumptionStates: readonly AssumptionState[];
}

export interface DecisionAssessment {
  id: string;
  status: DecisionState;
  /** All directly drifted upstream root IDs, excluding the node itself. */
  riskSources: string[];
}

/** Recalculate from current inputs, so recovery clears obsolete propagated risk. */
export function assessDecisions(nodes: readonly DecisionNode[]): DecisionAssessment[] {
  const byId = new Map<string, DecisionNode>();
  const downstream = new Map<string, Set<string>>();
  for (const node of nodes) {
    if (!node.id || byId.has(node.id)) throw new Error('Missing or duplicate decision ID.');
    if (node.assumptionStates.some(s => !['HOLDING', 'BROKEN', 'UNKNOWN'].includes(s))) throw new Error('Invalid assumption state.');
    byId.set(node.id, node);
    downstream.set(node.id, new Set());
  }
  for (const node of nodes) {
    for (const upstreamId of node.dependsOn) {
      const children = downstream.get(upstreamId);
      if (!children) throw new Error(`Unknown upstream decision: ${upstreamId}`);
      children.add(node.id);
    }
  }
  const direct = new Set(nodes.filter(n => n.assumptionStates.includes('BROKEN')).map(n => n.id));
  const sources = new Map(nodes.map(n => [n.id, new Set<string>()]));
  for (const root of direct) {
    const visited = new Set([root]);
    const queue = [root];
    for (let i = 0; i < queue.length; i++) {
      for (const child of downstream.get(queue[i])!) {
        if (visited.has(child)) continue;
        visited.add(child);
        sources.get(child)!.add(root);
        queue.push(child);
      }
    }
  }
  return nodes.map(node => {
    const riskSources = [...sources.get(node.id)!].sort();
    const status: DecisionState = direct.has(node.id) ? 'DRIFTED'
      : riskSources.length ? 'AT_RISK'
      : node.assumptionStates.length === 0 || node.assumptionStates.includes('UNKNOWN') ? 'UNKNOWN'
      : 'VALID';
    return { id: node.id, status, riskSources };
  });
}
