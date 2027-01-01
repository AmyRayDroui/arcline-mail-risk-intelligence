import { Link } from 'react-router-dom';
import type { EmailListItem, GraphEdge, GraphNode } from '@mri/shared';
import type { EntityType } from '@mri/shared';
import { RiskBadge } from '../../components/RiskBadge.tsx';
import { displaySender, displaySubject } from '../../lib/format.ts';
import { ASSERTION_NOTE, RELATION_PHRASE } from '../../lib/labels.ts';
import styles from './ConnectionsPage.module.css';

interface NodePanelProps {
  node: GraphNode | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
  emails: EmailListItem[];
}

const ENTITY_LABEL: Record<EntityType, string> = {
  person: 'person',
  organization: 'organization',
  amount: 'amount',
  account: 'account',
  location: 'location',
  reference: 'document',
};

export function NodePanel({ node, nodes, edges, emails }: NodePanelProps) {
  if (!node) {
    return (
      <aside className={styles.panel} aria-label="Selected entity">
        <h2 className={styles.panelTitle}>Entity details</h2>
        <p className={styles.panelEmpty}>Select a node to see its connections and emails.</p>
      </aside>
    );
  }

  const nodeByKey = new Map(nodes.map((item) => [item.key, item]));
  const connections = edges.filter((edge) => edge.fromKey === node.key || edge.toKey === node.key);
  const emailIds = [...new Set([
    ...node.emailIds,
    ...connections.flatMap((edge) => edge.emailIds),
  ])];
  const emailById = new Map(emails.map((email) => [email.id, email]));

  const connectionText = (edge: GraphEdge): string => {
    const fromName = nodeByKey.get(edge.fromKey)?.name ?? edge.fromKey;
    const toName = nodeByKey.get(edge.toKey)?.name ?? edge.toKey;
    const note = ASSERTION_NOTE[edge.assertion];
    return `${fromName} ${RELATION_PHRASE[edge.type]} ${toName}${note ? ` (${note})` : ''}`;
  };

  return (
    <aside className={styles.panel} aria-label="Selected entity">
      <div className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>{node.name}</h2>
          <p className={styles.panelMeta}>
            {ENTITY_LABEL[node.type]}, seen in {node.emailIds.length}{' '}
            {node.emailIds.length === 1 ? 'email' : 'emails'}, {node.degree}{' '}
            {node.degree === 1 ? 'connection' : 'connections'}
          </p>
        </div>
        <RiskBadge level={node.maxLevel} />
      </div>

      <section className={styles.panelBlock} aria-labelledby="connections-heading">
        <h3 id="connections-heading" className={styles.panelSectionTitle}>Connections</h3>
        {connections.length === 0 ? (
          <p className={styles.panelEmpty}>No connections extracted for this entity.</p>
        ) : (
          <ul className={styles.connectionSentences}>
            {connections.map((edge) => (
              <li key={edge.id}>{connectionText(edge)}</li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panelBlock} aria-labelledby="related-emails-heading">
        <h3 id="related-emails-heading" className={styles.panelSectionTitle}>Emails</h3>
        {emailIds.length === 0 ? (
          <p className={styles.panelEmpty}>No emails are linked to this entity.</p>
        ) : (
          <ul className={styles.emailLinks}>
            {emailIds.map((id) => {
              const email = emailById.get(id);
              const label = email
                ? `${displaySubject(email.subject)} · ${displaySender(email.from)}`
                : 'Open email';
              return (
                <li key={id}>
                  <Link to={`/emails/${encodeURIComponent(id)}`}>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </aside>
  );
}
