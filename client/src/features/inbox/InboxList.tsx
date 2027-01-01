import { Link } from 'react-router-dom';
import type { EmailListItem } from '@mri/shared';
import { isPendingStatus } from '../../api/client.ts';
import { RiskBadge } from '../../components/RiskBadge.tsx';
import { displaySender, displaySubject, formatShortDate } from '../../lib/format.ts';
import styles from './InboxList.module.css';

interface InboxListProps {
  emails: EmailListItem[];
  currentId?: string;
  search: string;
}

export function InboxListSkeleton() {
  return (
    <ul className={styles.skeletonList} aria-busy="true" aria-label="Loading emails">
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <li key={index} className={styles.skeletonRow}>
          <span className={styles.bar} aria-hidden="true" />
          <span className={styles.bar} aria-hidden="true" />
          <span className={styles.barWide} aria-hidden="true" />
          <span className={styles.bar} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}

export function InboxList({ emails, currentId, search }: InboxListProps) {
  return (
    <ul className={styles.list}>
      {emails.map((email) => {
        const isCurrent = email.id === currentId;
        const pending = isPendingStatus(email.status);
        const failed = email.status === 'failed';
        return (
          <li key={email.id}>
            <Link
              to={`/emails/${encodeURIComponent(email.id)}${search}`}
              className={styles.row}
              aria-current={isCurrent ? 'true' : undefined}
            >
              <span className={styles.who}>{displaySender(email.from)}</span>
              <time className={styles.date} dateTime={email.date ?? undefined}>
                {formatShortDate(email.date)}
              </time>
              <span className={styles.subject}>{displaySubject(email.subject)}</span>
              <span className={styles.badgeWrap}>
                <RiskBadge level={email.level} pending={pending} failed={failed} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
