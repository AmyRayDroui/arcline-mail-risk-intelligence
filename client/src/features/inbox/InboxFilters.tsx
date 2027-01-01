import type { EmailListItem, RiskLevel } from '@mri/shared';
import { RISK_LEVELS } from '@mri/shared';
import { LEVEL_LABEL } from '../../lib/labels.ts';
import styles from './InboxFilters.module.css';

export type LevelFilter = RiskLevel | 'all';

const DISPLAY_LEVELS: RiskLevel[] = [...RISK_LEVELS].reverse();

interface InboxFiltersProps {
  query: string;
  level: LevelFilter;
  emails: EmailListItem[];
  onQueryChange: (next: string) => void;
  onLevelChange: (next: LevelFilter) => void;
}

export function InboxFilters({
  query,
  level,
  emails,
  onQueryChange,
  onLevelChange,
}: InboxFiltersProps) {
  const counts: Record<RiskLevel, number> = {
    high: 0,
    medium: 0,
    low: 0,
    none: 0,
  };
  for (const email of emails) {
    if (email.level !== null) counts[email.level] += 1;
  }

  return (
    <div className={styles.filters}>
      <label className="sr-only" htmlFor="inbox-search">
        Search sender or subject
      </label>
      <input
        id="inbox-search"
        type="search"
        className={styles.search}
        placeholder="Search sender or subject"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
      />
      <div className={styles.seg} role="group" aria-label="Filter by risk">
        <button
          type="button"
          className={styles.segButton}
          aria-pressed={level === 'all'}
          onClick={() => onLevelChange('all')}
        >
          All {emails.length}
        </button>
        {DISPLAY_LEVELS.map((lvl) => (
          <button
            key={lvl}
            type="button"
            className={styles.segButton}
            aria-pressed={level === lvl}
            onClick={() => onLevelChange(lvl)}
          >
            {LEVEL_LABEL[lvl]} {counts[lvl]}
          </button>
        ))}
      </div>
    </div>
  );
}
