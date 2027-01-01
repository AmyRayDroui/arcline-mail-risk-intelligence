import { Link } from 'react-router-dom';
import type { GraphNode } from '@mri/shared';
import { RiskBadge } from '../../components/RiskBadge.tsx';
import { ENTITY_GROUP } from '../../lib/labels.ts';
import styles from './ConnectionsPage.module.css';

interface ConnectionsListProps {
  nodes: GraphNode[];
  selectedKey: string | null;
}

const LEVEL_ORDER = { high: 0, medium: 1, low: 2, none: 3 } as const;

export function ConnectionsList({ nodes, selectedKey }: ConnectionsListProps) {
  const sorted = [...nodes].sort((a, b) =>
    LEVEL_ORDER[a.maxLevel] - LEVEL_ORDER[b.maxLevel] ||
    b.degree - a.degree ||
    a.name.localeCompare(b.name),
  );

  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption className="sr-only">Entities sorted by risk, then number of connections</caption>
        <thead>
          <tr>
            <th scope="col">Entity</th>
            <th scope="col">Type</th>
            <th scope="col">Risk</th>
            <th scope="col">Connections</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((node) => (
            <tr key={node.key} aria-current={node.key === selectedKey ? 'true' : undefined}>
              <th scope="row">
                <Link to={`/connections?node=${encodeURIComponent(node.key)}`}>
                  {node.name}
                </Link>
              </th>
              <td>{ENTITY_GROUP[node.type]}</td>
              <td><RiskBadge level={node.maxLevel} /></td>
              <td>{node.degree}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
