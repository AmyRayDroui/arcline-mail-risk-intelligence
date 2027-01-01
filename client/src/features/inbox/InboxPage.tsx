import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLocation, useParams, useSearchParams } from 'react-router-dom';
import type { EmailListItem, RiskLevel } from '@mri/shared';
import { RISK_LEVELS } from '@mri/shared';
import { useEmailList } from '../../api/queries.ts';
import btnStyles from '../../components/Button.module.css';
import { StateMessage } from '../../components/StateMessage.tsx';
import { InboxFilters, type LevelFilter } from './InboxFilters.tsx';
import { InboxList, InboxListSkeleton } from './InboxList.tsx';
import styles from './InboxPage.module.css';

const isRiskLevel = (value: string | null): value is RiskLevel =>
  value !== null && (RISK_LEVELS as readonly string[]).includes(value);

function matchesFilter(email: EmailListItem, query: string, level: LevelFilter): boolean {
  if (level !== 'all' && email.level !== level) return false;
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const from = (email.from ?? '').toLowerCase();
  const subject = (email.subject ?? '').toLowerCase();
  return from.includes(trimmed) || subject.includes(trimmed);
}

function noMatchText(query: string, level: LevelFilter): string {
  const trimmed = query.trim();
  if (trimmed && level !== 'all') {
    return `No emails match "${trimmed}" with ${level} risk.`;
  }
  if (trimmed) {
    return `No emails match "${trimmed}".`;
  }
  return `No emails with ${level} risk.`;
}

interface InboxPageProps {
  onOpenAddDialog: (trigger: HTMLElement | null) => void;
  renderDetail: (emailId: string | undefined, headingRef: React.RefObject<HTMLHeadingElement | null>) => ReactNode;
}

export function InboxPage({ onOpenAddDialog, renderDetail }: InboxPageProps) {
  const { id } = useParams<{ id: string }>();
  const { pathname, search } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const addTriggerRef = useRef<HTMLButtonElement | null>(null);
  const didMountRef = useRef(false);

  const listQuery = useEmailList();
  const rawLevel = searchParams.get('level');
  const level: LevelFilter = isRiskLevel(rawLevel) ? rawLevel : 'all';
  const query = searchParams.get('q') ?? '';

  const emails = listQuery.data?.emails ?? [];
  const filteredEmails = useMemo(
    () => emails.filter((email) => matchesFilter(email, query, level)),
    [emails, query, level],
  );

  const activeId = id ?? filteredEmails[0]?.id ?? emails[0]?.id;

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    headingRef.current?.focus();
  }, [pathname]);

  const setQuery = (next: string) => {
    const params = new URLSearchParams(searchParams);
    if (next) params.set('q', next);
    else params.delete('q');
    setSearchParams(params, { replace: true });
  };

  const setLevel = (next: LevelFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next !== 'all') params.set('level', next);
    else params.delete('level');
    setSearchParams(params, { replace: true });
  };

  const clearFilters = () => {
    setSearchParams({}, { replace: true });
  };

  return (
    <div className={`${styles.layout} ${id ? styles.hasSelection : ''}`}>
      <section className={styles.inbox} aria-label="Inbox">
        {!id ? (
          <h1 ref={headingRef} tabIndex={-1} className="sr-only">
            Inbox
          </h1>
        ) : null}

        <InboxFilters
          query={query}
          level={level}
          emails={emails}
          onQueryChange={setQuery}
          onLevelChange={setLevel}
        />

        {listQuery.isPending ? (
          <InboxListSkeleton />
        ) : listQuery.isError ? (
          <div className={styles.inboxState}>
            <StateMessage
              tone="error"
              role="alert"
              action={
                <button
                  type="button"
                  className={btnStyles.btn}
                  onClick={() => void listQuery.refetch()}
                >
                  Try again
                </button>
              }
            >
              Cannot reach the server. Check that it is running, then try again.
            </StateMessage>
          </div>
        ) : emails.length === 0 ? (
          <div className={styles.inboxState}>
            <StateMessage
              action={
                <button
                  ref={addTriggerRef}
                  type="button"
                  className={`${btnStyles.btn} ${btnStyles.main}`}
                  onClick={() => onOpenAddDialog(addTriggerRef.current)}
                >
                  Add email
                </button>
              }
            >
              The mailbox is empty. Add an email to see who is involved and whether it looks risky.
            </StateMessage>
          </div>
        ) : filteredEmails.length === 0 ? (
          <div className={styles.inboxState}>
            <StateMessage
              action={
                <button
                  type="button"
                  className={btnStyles.btn}
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              }
            >
              {noMatchText(query, level)}
            </StateMessage>
          </div>
        ) : (
          <InboxList
            emails={filteredEmails}
            currentId={id ?? activeId}
            search={search}
          />
        )}
      </section>

      <div className={styles.detail}>
        <div className={styles.detailInner}>
          {renderDetail(activeId, headingRef)}
        </div>
      </div>
    </div>
  );
}
