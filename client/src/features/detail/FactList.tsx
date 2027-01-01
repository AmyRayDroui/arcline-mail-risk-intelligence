import type { Extraction } from '@mri/shared';
import styles from './FactList.module.css';

interface FactListProps {
  facts: Extraction['facts'];
  asks: Extraction['asks'];
}

export function FactList({ facts, asks }: FactListProps) {
  return (
    <section className={styles.block} aria-label="Key facts">
      <h2 className={styles.heading}>Key facts</h2>
      {facts.length === 0 ? (
        <p className={styles.empty}>No key facts extracted.</p>
      ) : (
        <dl className={styles.facts}>
          {facts.map((fact, index) => (
            <div key={`${fact.kind}-${fact.value}-${index}`} className={styles.factRow}>
              <dt className={styles.meaning}>{fact.meaning}</dt>
              <dd className={styles.value}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {asks.length > 0 ? (
        <>
          <h3 className={styles.subHeading}>What is being asked</h3>
          <ul className={styles.asks}>
            {asks.map((ask, index) => (
              <li key={`${ask.action}-${index}`} className={styles.askRow}>
                <span>{ask.action}</span>
                {ask.deadline ? (
                  <span className={styles.deadline}>(deadline: {ask.deadline})</span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
