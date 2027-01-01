import { useEffect, useMemo, useRef } from 'react';
import { select } from 'd3-selection';
import { zoom as createZoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import type { GraphEdge, GraphNode } from '@mri/shared';
import type { GraphPositions } from './layout.ts';
import styles from './ConnectionsPage.module.css';

interface ConnectionsGraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  positions: GraphPositions;
  selectedKey: string | null;
  onSelect: (key: string) => void;
}

const ENTITY_LABEL: Record<GraphNode['type'], string> = {
  person: 'person',
  organization: 'organization',
  account: 'account',
  amount: 'amount',
  location: 'location',
  reference: 'document',
};

const ASSERTION_CLASS = {
  stated: styles.edgeStated,
  inferred: styles.edgeInferred,
  alleged: styles.edgeAlleged,
} as const;

const LEVEL_LABEL = {
  high: 'high risk',
  medium: 'medium risk',
  low: 'low risk',
  none: 'no risk',
} as const;

const nodeRadius = (degree: number) => Math.min(22, 11 + Math.sqrt(degree) * 2.2);

function polygonPoints(radius: number, sides: number, rotation = -Math.PI / 2): string {
  return Array.from({ length: sides }, (_, index) => {
    const angle = rotation + (index * Math.PI * 2) / sides;
    return `${(Math.cos(angle) * radius).toFixed(1)},${(Math.sin(angle) * radius).toFixed(1)}`;
  }).join(' ');
}

function Shape({ type, radius }: { type: GraphNode['type']; radius: number }) {
  if (type === 'person') return <circle className={styles.shape} r={radius} />;
  if (type === 'organization') {
    return (
      <rect
        className={styles.shape}
        x={-radius}
        y={-radius}
        width={radius * 2}
        height={radius * 2}
        rx="3"
      />
    );
  }
  if (type === 'account') {
    return <polygon className={styles.shape} points={polygonPoints(radius, 6, 0)} />;
  }
  if (type === 'amount') {
    return <polygon className={styles.shape} points={polygonPoints(radius, 4)} />;
  }
  if (type === 'location') {
    return <polygon className={styles.shape} points={polygonPoints(radius, 3)} />;
  }
  return (
    <path
      className={styles.shape}
      d={`M${-radius},${-radius} h${radius * 1.15} l${radius * 0.85},${radius * 0.85} v${radius * 1.15} h${-radius * 2} z M${radius * 0.15},${-radius} v${radius * 0.85} h${radius * 0.85}`}
    />
  );
}

function graphViewBox(nodes: GraphNode[], positions: GraphPositions) {
  if (nodes.length === 0) return { minX: 0, minY: 0, width: 1000, height: 700 };
  const extents = nodes.map((node) => {
    const point = positions[node.key] ?? { x: 500, y: 350 };
    const labelRadius = Math.min(170, Math.max(70, node.name.length * 4.2));
    return {
      minX: point.x - labelRadius,
      maxX: point.x + labelRadius,
      minY: point.y - 55,
      maxY: point.y + 55,
    };
  });
  const padding = 55;
  const minX = Math.min(...extents.map((extent) => extent.minX)) - padding;
  const minY = Math.min(...extents.map((extent) => extent.minY)) - padding;
  return {
    minX,
    minY,
    width: Math.max(700, Math.max(...extents.map((extent) => extent.maxX)) - minX + padding),
    height: Math.max(500, Math.max(...extents.map((extent) => extent.maxY)) - minY + padding),
  };
}

export function ConnectionsGraph({ nodes, edges, positions, selectedKey, onSelect }: ConnectionsGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const graphGroupRef = useRef<SVGGElement | null>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const viewBox = useMemo(() => graphViewBox(nodes, positions), [nodes, positions]);
  const nodeKeys = useMemo(() => new Set(nodes.map((node) => node.key)), [nodes]);
  const validEdges = useMemo(
    () => edges.filter((edge) => nodeKeys.has(edge.fromKey) && nodeKeys.has(edge.toKey)),
    [edges, nodeKeys],
  );
  const neighbourKeys = useMemo(() => {
    const neighbours = new Set<string>();
    if (selectedKey) {
      neighbours.add(selectedKey);
      for (const edge of validEdges) {
        if (edge.fromKey === selectedKey) neighbours.add(edge.toKey);
        if (edge.toKey === selectedKey) neighbours.add(edge.fromKey);
      }
    }
    return neighbours;
  }, [selectedKey, validEdges]);
  const labelKeys = useMemo(() => {
    const topNodes = [...nodes]
      .sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name))
      .slice(0, 10);
    return new Set([...neighbourKeys, ...topNodes.map((node) => node.key)]);
  }, [nodes, neighbourKeys]);

  useEffect(() => {
    const svgElement = svgRef.current;
    const graphGroup = graphGroupRef.current;
    if (!svgElement || !graphGroup) return;

    const svg = select(svgElement);
    const currentViewBox = () => {
      const values = svgElement.getAttribute('viewBox')?.trim().split(/\s+/).map(Number);
      if (values?.length === 4 && values.every(Number.isFinite)) {
        const [x, y, width, height] = values;
        if (x !== undefined && y !== undefined && width !== undefined && height !== undefined) {
          return [[x, y], [x + width, y + height]] as [[number, number], [number, number]];
        }
      }
      return [
        [viewBox.minX, viewBox.minY],
        [viewBox.minX + viewBox.width, viewBox.minY + viewBox.height],
      ] as [[number, number], [number, number]];
    };
    const zoom = createZoom<SVGSVGElement, unknown>()
      .extent(currentViewBox)
      .scaleExtent([0.3, 4])
      .filter((event) => {
        if (event.type === 'touchstart') return (event as TouchEvent).touches.length > 1;
        return (!event.ctrlKey || event.type === 'wheel') && !event.button;
      })
      .clickDistance(5)
      .on('zoom', (event) => {
        graphGroup.setAttribute('transform', event.transform.toString());
        const [[left, top], [right, bottom]] = currentViewBox();
        const bounds = svgElement.getBoundingClientRect();
        const width = bounds.width || svgElement.clientWidth;
        const height = bounds.height || svgElement.clientHeight;
        const effectiveScale = Math.min(width / (right - left), height / (bottom - top)) * event.transform.k;
        svgElement.setAttribute('data-label-mode', effectiveScale < 0.9 ? 'sparse' : 'all');
      });

    zoomRef.current = zoom;
    svg.call(zoom);

    const isNarrow = window.matchMedia?.('(max-width: 820px)').matches ?? false;
    const focusNode = nodes.find((node) => node.key === selectedKey) ?? [...nodes]
      .sort((a, b) => {
        const highRiskFirst = Number(b.maxLevel === 'high') - Number(a.maxLevel === 'high');
        return highRiskFirst || b.degree - a.degree;
      })[0];
    if (isNarrow && focusNode) {
      const groupKeys = new Set([focusNode.key]);
      for (const edge of validEdges) {
        if (edge.fromKey === focusNode.key) groupKeys.add(edge.toKey);
        if (edge.toKey === focusNode.key) groupKeys.add(edge.fromKey);
      }
      const groupNodes = nodes.filter((node) => groupKeys.has(node.key) && positions[node.key]);
      const groupBounds = groupNodes.reduce(
        (bounds, node) => {
          const point = positions[node.key] ?? { x: 500, y: 350 };
          const labelRadius = Math.max(40, node.name.length * 3.4);
          return {
            minX: Math.min(bounds.minX, point.x - labelRadius),
            maxX: Math.max(bounds.maxX, point.x + labelRadius),
            minY: Math.min(bounds.minY, point.y - 16),
            maxY: Math.max(bounds.maxY, point.y + 44),
          };
        },
        { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
      );
      const center = Number.isFinite(groupBounds.minX)
        ? { x: (groupBounds.minX + groupBounds.maxX) / 2, y: (groupBounds.minY + groupBounds.maxY) / 2 }
        : { x: 500, y: 350 };
      const [[left, top], [right, bottom]] = currentViewBox();
      const viewWidth = right - left;
      const viewHeight = bottom - top;
      const bounds = svgElement.getBoundingClientRect();
      const width = bounds.width || svgElement.clientWidth;
      const height = bounds.height || svgElement.clientHeight;
      const baseScale = Math.min(width / viewWidth, height / viewHeight);
      const groupWidth = groupBounds.maxX - groupBounds.minX;
      const groupHeight = groupBounds.maxY - groupBounds.minY;
      const scale = baseScale > 0 && groupWidth > 0 && groupHeight > 0
        ? Math.max(0.3, Math.min(4, 0.82 * Math.min(width / groupWidth, height / groupHeight) / baseScale))
        : 1.5;
      const initial = zoomIdentity
        .translate(viewBox.minX + viewBox.width / 2 - center.x * scale, viewBox.minY + viewBox.height / 2 - center.y * scale)
        .scale(scale);
      svg.call(zoom.transform, initial);
    } else {
      svg.call(zoom.transform, zoomIdentity);
    }

    return () => {
      svg.on('.zoom', null);
      zoomRef.current = null;
    };
  }, []);

  const zoomBy = (factor: number) => {
    const svgElement = svgRef.current;
    const zoom = zoomRef.current;
    if (svgElement && zoom) select(svgElement).call(zoom.scaleBy, factor);
  };

  const fit = () => {
    const svgElement = svgRef.current;
    const zoom = zoomRef.current;
    if (svgElement && zoom) select(svgElement).call(zoom.transform, zoomIdentity);
  };

  return (
    <div className={styles.graphFrame}>
      <svg
        ref={svgRef}
        className={styles.graph}
        viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
        role="group"
        aria-label="Connections graph. Select an entity to show its connections and emails."
        data-label-mode="all"
      >
        <g ref={graphGroupRef}>
          <g className={styles.edges} aria-hidden="true">
            {validEdges.map((edge) => {
              const from = positions[edge.fromKey];
              const to = positions[edge.toKey];
              if (!from || !to) return null;
              const related = selectedKey !== null && (edge.fromKey === selectedKey || edge.toKey === selectedKey);
              return (
                <line
                  key={edge.id}
                  className={`${styles.edge} ${ASSERTION_CLASS[edge.assertion]} ${selectedKey && !related ? styles.edgeFaded : ''}`}
                  data-assertion={edge.assertion}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                />
              );
            })}
          </g>
          <g className={styles.nodes}>
            {nodes.map((node) => {
              const point = positions[node.key];
              if (!point) return null;
              const radius = nodeRadius(node.degree);
              const isSelected = selectedKey === node.key;
              const isNeighbour = selectedKey !== null && neighbourKeys.has(node.key);
              const labelClass = labelKeys.has(node.key) ? styles.labelHighlight : '';
              return (
                <g
                  key={node.key}
                  className={`${styles.node} ${isSelected ? styles.selected : ''} ${selectedKey && !isNeighbour ? styles.nodeFaded : ''} ${labelClass}`}
                  data-key={node.key}
                  data-level={node.maxLevel}
                  transform={`translate(${point.x},${point.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.name}, ${ENTITY_LABEL[node.type]}, ${LEVEL_LABEL[node.maxLevel]}, ${node.degree} ${node.degree === 1 ? 'connection' : 'connections'}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelect(node.key)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(node.key);
                    }
                  }}
                >
                  <title>{node.name}</title>
                  <Shape type={node.type} radius={radius} />
                  <text className={styles.nodeLabel} y={radius + 16} textAnchor="middle">
                    {node.name}
                  </text>
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      <div className={styles.zoomControls} aria-label="Graph zoom controls">
        <button type="button" className={styles.controlButton} onClick={() => zoomBy(1.2)}>Zoom in</button>
        <button type="button" className={styles.controlButton} onClick={() => zoomBy(1 / 1.2)}>Zoom out</button>
        <button type="button" className={styles.controlButton} onClick={fit}>Fit</button>
      </div>
    </div>
  );
}
