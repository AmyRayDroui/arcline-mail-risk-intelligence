import { useEffect, useRef } from 'react';
import styles from './ConnectionsPage.module.css';

export function ConnectionsPage() {
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>
        Connections
      </h1>
      <p className={styles.note}>The connections graph is built in the next phase.</p>
    </section>
  );
}
