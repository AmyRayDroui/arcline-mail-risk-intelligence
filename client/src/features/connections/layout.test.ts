import { describe, expect, it } from 'vitest';
import type { GraphResponse } from '@mri/shared';
import seedGraphData from './seed-graph.test-fixture.json';
import { layout } from './layout.ts';

const seedGraph = seedGraphData as GraphResponse;

describe('connections layout', () => {
  it('is stable, keeps prior positions close, copies input, and does not overlap seed graph nodes', () => {
    const originalNodes = structuredClone(seedGraph.nodes);
    const originalEdges = structuredClone(seedGraph.edges);
    const first = layout(seedGraph);
    const second = layout(seedGraph);

    expect(second).toEqual(first);
    expect(seedGraph.nodes).toEqual(originalNodes);
    expect(seedGraph.edges).toEqual(originalEdges);

    const prior = Object.fromEntries(
      Object.entries(first).map(([key, point]) => [key, { x: point.x + 8, y: point.y - 6 }]),
    );
    const refreshed = layout(seedGraph, prior);
    for (const key of Object.keys(first)) {
      const before = prior[key]!;
      const after = refreshed[key]!;
      expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(100);
    }

    for (let left = 0; left < seedGraph.nodes.length; left += 1) {
      for (let right = left + 1; right < seedGraph.nodes.length; right += 1) {
        const leftNode = seedGraph.nodes[left]!;
        const rightNode = seedGraph.nodes[right]!;
        const a = first[leftNode.key]!;
        const b = first[rightNode.key]!;
        const radiusA = Math.min(22, 11 + Math.sqrt(leftNode.degree) * 2.2);
        const radiusB = Math.min(22, 11 + Math.sqrt(rightNode.degree) * 2.2);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(radiusA + radiusB);
      }
    }
  });
});
