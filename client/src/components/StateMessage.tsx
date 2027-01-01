import type { ReactNode } from 'react';
import styles from './StateMessage.module.css';

interface StateMessageProps {
  tone?: 'plain' | 'error' | 'warn';
  children: ReactNode;
  action?: ReactNode;
  role?: 'status' | 'alert';
}

export function StateMessage({
  tone = 'plain',
  children,
  action,
  role,
}: StateMessageProps) {
  const toneClass = tone === 'error' ? styles.err : tone === 'warn' ? styles.warn : '';
  return (
    <div className={styles.card} role={role}>
      <p className={`${styles.text} ${toneClass}`}>{children}</p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}
