import type { Analysis, Email } from '@mri/shared';
import { RiskBars } from '../../components/RiskBadge.tsx';
import { evidenceSource, raisedReason } from '../../lib/format.ts';
import { LEVEL_LABEL, TAG_LABEL } from '../../lib/labels.ts';
import styles from './Verdict.module.css';

interface VerdictProps {
  analysis: Analysis;
  email: Email;
}

export function Verdict({ analysis, email }: VerdictProps) {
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
      <div className={styles.body}>
        <div className={styles.summary}>
          <p className={styles.rationale}>{assessment.rationale}</p>
          {raisedFrom && reason ? (
            <p className={styles.raised}>
              The model rated this {raisedFrom}. It was raised because {reason}
            </p>
          ) : null}
        </div>
        {assessment.evidence.length > 0 ? (
          <div className={styles.evidence}>
            <h3 className={styles.evidenceTitle}>Evidence</h3>
            <ul className={styles.evidenceList}>
              {assessment.evidence.map((quote, index) => (
                <li key={`${index}-${quote}`} className={styles.evidenceItem}>
                  <blockquote className={styles.quote} dir="auto">“{quote}”</blockquote>
                  <span className={styles.source}>{evidenceSource(email, quote)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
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
