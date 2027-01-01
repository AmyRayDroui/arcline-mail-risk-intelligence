import type { RiskLevel } from '@mri/shared';
import { LEVEL_LABEL } from '../lib/labels.ts';
import styles from './RiskBadge.module.css';

const ACTIVE_BARS: Record<RiskLevel, number> = {
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

const BAR_CLASS: Record<RiskLevel, string | undefined> = {
  high: styles.barHigh,
  medium: styles.barMedium,
  low: styles.barLow,
  none: styles.barNone,
};

interface RiskBarsProps {
  level: RiskLevel;
  large?: boolean;
}

export function RiskBars({ level, large = false }: RiskBarsProps) {
  const filled = ACTIVE_BARS[level];
  const colorClass = BAR_CLASS[level] ?? '';
  return (
    <svg
      className={large ? styles.barsLarge : styles.bars}
      viewBox="0 0 16 14"
      aria-hidden="true"
    >
      <rect x="0" y="9" width="4" height="5" className={`${colorClass} ${filled >= 1 ? '' : styles.off}`} />
      <rect x="5.5" y="4.5" width="4" height="9.5" className={`${colorClass} ${filled >= 2 ? '' : styles.off}`} />
      <rect x="11" y="0" width="4" height="14" className={`${colorClass} ${filled >= 3 ? '' : styles.off}`} />
    </svg>
  );
}

interface RiskBadgeProps {
  level: RiskLevel | null;
  pending?: boolean;
  failed?: boolean;
}

export function RiskBadge({ level, pending = false, failed = false }: RiskBadgeProps) {
  if (pending) {
    return <span className={styles.pending}>Analyzing</span>;
  }
  if (failed || level === null) {
    return <span className={styles.pending}>Failed</span>;
  }

  return (
    <span className={styles.badge} data-level={level}>
      <RiskBars level={level} />
      {LEVEL_LABEL[level]}
    </span>
  );
}
