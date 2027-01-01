import type { Analysis } from '@mri/shared';
import { RiskBars } from '../../components/RiskBadge.tsx';
import { raisedReason } from '../../lib/format.ts';
import { LEVEL_LABEL, TAG_LABEL } from '../../lib/labels.ts';
import styles from './Verdict.module.css';

interface VerdictProps {
  analysis: Analysis;
}

export function Verdict({ analysis }: VerdictProps) {
  const { assessment } = analysis;
  const levelText = assessment.level === 'none'
    ? 'No risk found'
    : `${LEVEL_LABEL[assessment.level]} risk`;
  const raisedFrom = assessment.raisedFrom;
  const reason = raisedReason(analysis);

  return (
    <section className={styles.verdict} data-level={assessment.level} aria-label="Risk verdict">
      <h2 className={styles.title}>
        <RiskBars level={assessment.level} large />
        {levelText}
      </h2>
      <p className={styles.rationale}>{assessment.rationale}</p>
      {raisedFrom && reason ? (
        <p className={styles.raised}>
          The model rated this {raisedFrom}. It was raised because {reason}
        </p>
      ) : null}
      {assessment.tags.length > 0 ? (
        <ul className={styles.tags}>
          {assessment.tags.map((tag) => (
            <li key={tag} className={styles.tag}>
              {TAG_LABEL[tag]}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
