import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationNodeDatum,
} from 'd3-force';
import type { GraphResponse } from '@mri/shared';

export interface NodePosition {
  x: number;
  y: number;
}

export type GraphPositions = Readonly<Record<string, NodePosition>>;

const SCALE_X = 1.7;
const SCALE_Y = 0.8;

interface LayoutNode extends SimulationNodeDatum {
  key: string;
  collisionRadius: number;
}

interface LayoutLink {
  source: string | LayoutNode;
  target: string | LayoutNode;
}

const collisionRadius = (name: string): number =>
  28 + Math.min(20, name.length * 0.3);

/**
 * Compute a repeatable graph layout. Force simulation mutates its nodes and
 * links, so both are local copies and the API response stays untouched.
 */
export function layout(
  graph: GraphResponse,
  earlierPositions: GraphPositions = {},
): GraphPositions {
  if (graph.nodes.length === 0) return {};

  const nodes: LayoutNode[] = graph.nodes.map((node) => {
    const earlier = earlierPositions[node.key];
    const x = earlier ? 500 + (earlier.x - 500) / SCALE_X : undefined;
    const y = earlier ? 350 + (earlier.y - 350) / SCALE_Y : undefined;
    return {
      key: node.key,
      collisionRadius: collisionRadius(node.name),
      ...(earlier && x !== undefined && y !== undefined ? { x, y, fx: x, fy: y } : {}),
    };
  });
  const nodeKeys = new Set(nodes.map((node) => node.key));
  const links: LayoutLink[] = graph.edges
    .filter((edge) => nodeKeys.has(edge.fromKey) && nodeKeys.has(edge.toKey))
    .map((edge) => ({ source: edge.fromKey, target: edge.toKey }));

  const simulation = forceSimulation(nodes)
    .force(
      'link',
      forceLink<LayoutNode, LayoutLink>(links)
        .id((node) => node.key)
        .distance(75)
        .strength(0.1),
    )
    .force('charge', forceManyBody<LayoutNode>().strength(-20))
    .force('center', forceCenter<LayoutNode>(500, 350))
    .force(
      'collide',
      forceCollide<LayoutNode>()
        .radius((node) => node.collisionRadius)
        .strength(1)
        .iterations(4),
    )
    .stop();

  for (let tick = 0; tick < 420; tick += 1) simulation.tick();

  return Object.fromEntries(
    nodes.map((node) => [
      node.key,
      {
        x: earlierPositions[node.key]?.x ?? 500 + ((node.x ?? 500) - 500) * SCALE_X,
        y: earlierPositions[node.key]?.y ?? 350 + ((node.y ?? 350) - 350) * SCALE_Y,
      },
    ]),
  );
}
