import type { Assertion, EntityType } from '@mri/shared';
import { ENTITY_GROUP } from '../../lib/labels.ts';
import styles from './ConnectionsPage.module.css';

const SHAPES: EntityType[] = [
  'person',
  'organization',
  'account',
  'amount',
  'reference',
  'location',
];
const ASSERTIONS: Assertion[] = ['stated', 'inferred', 'alleged'];
const ASSERTION_LABEL: Record<Assertion, string> = {
  stated: 'Stated',
  inferred: 'Inferred',
  alleged: 'Alleged',
};

function LegendShape({ type }: { type: EntityType }) {
  if (type === 'person') return <circle cx="10" cy="10" r="7" />;
  if (type === 'organization') return <rect x="3" y="3" width="14" height="14" rx="2" />;
  if (type === 'account') return <polygon points="10,2 17,6 17,14 10,18 3,14 3,6" />;
  if (type === 'amount') return <polygon points="10,2 18,10 10,18 2,10" />;
  if (type === 'reference') return <path d="M4 2h8l4 4v12H4z M12 2v5h5" />;
  return <polygon points="10,2 18,17 2,17" />;
}

export function GraphLegend() {
  return (
    <div className={styles.legend} role="group" aria-label="Graph legend">
      <div className={styles.legendGroup} role="group" aria-label="Entity shapes">
        {SHAPES.map((type) => (
          <span className={styles.legendItem} key={type}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><LegendShape type={type} /></svg>
            {ENTITY_GROUP[type]}
          </span>
        ))}
      </div>
      <div className={styles.legendGroup} role="group" aria-label="Relationship lines">
        {ASSERTIONS.map((assertion) => (
          <span className={styles.legendItem} key={assertion}>
            <svg viewBox="0 0 28 12" aria-hidden="true">
              <line x1="1" y1="6" x2="27" y2="6" className={styles[`legend_${assertion}`]} />
            </svg>
            {ASSERTION_LABEL[assertion]}
          </span>
        ))}
      </div>
      <p className={styles.legendNote}>Node color shows the highest risk level.</p>
    </div>
  );
}
