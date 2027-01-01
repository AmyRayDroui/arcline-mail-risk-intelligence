import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { GraphResponse } from '@mri/shared';
import { useEmailList, useGraph } from '../../api/queries.ts';
import btnStyles from '../../components/Button.module.css';
import { StateMessage } from '../../components/StateMessage.tsx';
import { ConnectionsGraph } from './ConnectionsGraph.tsx';
import { ConnectionsList } from './ConnectionsList.tsx';
import { GraphLegend } from './GraphLegend.tsx';
import { layout, type GraphPositions } from './layout.ts';
import { NodePanel } from './NodePanel.tsx';
import styles from './ConnectionsPage.module.css';

export function ConnectionsPage() {
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const positionsRef = useRef<GraphPositions>({});
  const [searchParams, setSearchParams] = useSearchParams();
  const [companyHidden, setCompanyHidden] = useState(false);
  const [listMode, setListMode] = useState(false);
  const graphQuery = useGraph();
  const emailListQuery = useEmailList();
  const graph = graphQuery.data;
  const selectedKey = searchParams.get('node');
  const companyNode = graph?.companyKey
    ? graph.nodes.find((node) => node.key === graph.companyKey) ?? null
    : null;

  const visibleGraph = useMemo<GraphResponse | null>(() => {
    if (!graph) return null;
    if (!companyHidden || !graph.companyKey) return graph;
    return {
      ...graph,
      nodes: graph.nodes.filter((node) => node.key !== graph.companyKey),
      edges: graph.edges.filter(
        (edge) => edge.fromKey !== graph.companyKey && edge.toKey !== graph.companyKey,
      ),
    };
  }, [companyHidden, graph]);

  const positions = useMemo(() => {
    if (!visibleGraph) return {};
    return layout(visibleGraph, positionsRef.current);
  }, [visibleGraph]);

  useEffect(() => {
    positionsRef.current = positions;
  }, [positions]);

  const selectedNode = visibleGraph?.nodes.find((node) => node.key === selectedKey) ?? null;

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!selectedKey) return;
    const clearWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (event.target instanceof Element && event.target.closest('dialog[open]')) return;
      const next = new URLSearchParams(searchParams);
      next.delete('node');
      setSearchParams(next);
    };
    window.addEventListener('keydown', clearWithEscape);
    return () => window.removeEventListener('keydown', clearWithEscape);
  }, [searchParams, selectedKey, setSearchParams]);

  const selectNode = (key: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('node', key);
    setSearchParams(next);
  };

  const toggleCompany = () => {
    if (!companyHidden && selectedKey === companyNode?.key) {
      const next = new URLSearchParams(searchParams);
      next.delete('node');
      setSearchParams(next);
    }
    setCompanyHidden((hidden) => !hidden);
  };

  if (graphQuery.isPending) {
    return (
      <section className={styles.page}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>Connections</h1>
        <StateMessage role="status">Loading connections…</StateMessage>
      </section>
    );
  }

  if (graphQuery.isError || !graph) {
    return (
      <section className={styles.page}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>Connections</h1>
        <StateMessage
          tone="error"
          role="alert"
          action={(
            <button
              type="button"
              className={btnStyles.btn}
              onClick={() => void graphQuery.refetch()}
            >
              Try again
            </button>
          )}
        >
          Cannot reach the server. Check that it is running, then try again.
        </StateMessage>
      </section>
    );
  }

  const hasNodes = (visibleGraph?.nodes.length ?? 0) > 0;

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>Connections</h1>
      <div className={styles.toolbar}>
        <button
          type="button"
          className={btnStyles.btn}
          aria-pressed={listMode}
          onClick={() => setListMode((current) => !current)}
        >
          {listMode ? 'Show graph' : 'Show as list'}
        </button>
        {companyNode ? (
          <button
            type="button"
            className={btnStyles.btn}
            aria-pressed={companyHidden}
            onClick={toggleCompany}
          >
            {companyHidden ? `Show ${companyNode.name}` : `Hide ${companyNode.name}`}
          </button>
        ) : null}
      </div>

      {!hasNodes ? (
        <StateMessage>
          {graph.nodes.length === 0
            ? 'No connections yet. Add an email to build the graph.'
            : 'No connections to show. Show the company node to restore the graph.'}
        </StateMessage>
      ) : listMode ? (
        <div className={styles.listLayout}>
          <ConnectionsList nodes={visibleGraph?.nodes ?? []} selectedKey={selectedKey} />
          <NodePanel
            node={selectedNode}
            nodes={visibleGraph?.nodes ?? []}
            edges={visibleGraph?.edges ?? []}
            emails={emailListQuery.data?.emails ?? []}
          />
        </div>
      ) : (
        <div className={styles.graphLayout}>
          <div className={styles.canvas}>
            <GraphLegend />
            <ConnectionsGraph
              nodes={visibleGraph?.nodes ?? []}
              edges={visibleGraph?.edges ?? []}
              positions={positions}
              selectedKey={selectedNode?.key ?? null}
              onSelect={selectNode}
            />
          </div>
          <NodePanel
            node={selectedNode}
            nodes={visibleGraph?.nodes ?? []}
            edges={visibleGraph?.edges ?? []}
            emails={emailListQuery.data?.emails ?? []}
          />
        </div>
      )}
    </section>
  );
}
