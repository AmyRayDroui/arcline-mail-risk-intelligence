import { useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useEmailList } from '../api/queries.ts';
import btnStyles from './Button.module.css';
import styles from './AppShell.module.css';

interface AppShellProps {
  announcement: string;
  onOpenAddDialog: (trigger: HTMLElement | null) => void;
  children: ReactNode;
}

export function AppShell({ announcement, onOpenAddDialog, children }: AppShellProps) {
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const { pathname } = useLocation();
  const { data } = useEmailList();

  const onInbox = pathname === '/' || pathname.startsWith('/emails/');
  const onConnections = pathname === '/connections';
  const engineNote = data?.engine.note ?? null;
  const pending = data?.progress.pending ?? 0;
  const total = data?.progress.total ?? 0;

  return (
    <>
      <a className={styles.skip} href="#main-content">
        Skip to content
      </a>
      <header className={styles.header}>
        <Link to="/" className={styles.brand}>
          Mail Risk Intelligence
        </Link>
        <nav className={styles.nav} aria-label="Main">
          <Link
            to="/"
            className={styles.navLink}
            aria-current={onInbox ? 'page' : undefined}
          >
            Inbox
          </Link>
          <Link
            to="/connections"
            className={styles.navLink}
            aria-current={onConnections ? 'page' : undefined}
          >
            Connections
          </Link>
        </nav>
        <button
          ref={addButtonRef}
          type="button"
          className={`${btnStyles.btn} ${btnStyles.main} ${styles.addBtn}`}
          onClick={() => onOpenAddDialog(addButtonRef.current)}
        >
          Add email
        </button>
      </header>

      {(engineNote || pending > 0) ? (
        <div className={styles.notice} role="status">
          {engineNote ? <p>{engineNote}</p> : null}
          {pending > 0 ? (
            <p>Analyzing {pending} of {total} emails. You can open any email now.</p>
          ) : null}
        </div>
      ) : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <main id="main-content" className={styles.main} tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
