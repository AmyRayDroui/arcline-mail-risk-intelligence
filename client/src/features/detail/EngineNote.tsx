import type { Analysis } from '@mri/shared';
import btnStyles from '../../components/Button.module.css';
import { engineSummaryText } from '../../lib/format.ts';
import styles from './EngineNote.module.css';

interface EngineNoteProps {
  analysis: Analysis;
  reanalyzing: boolean;
  errorMessage: string | null;
  onReanalyze: () => void;
}

export function EngineNote({
  analysis,
  reanalyzing,
  errorMessage,
  onReanalyze,
}: EngineNoteProps) {
  return (
    <div className={styles.engine}>
      <span>{engineSummaryText(analysis)}</span>
      <button
        type="button"
        className={btnStyles.btn}
        disabled={reanalyzing}
        onClick={onReanalyze}
      >
        {reanalyzing ? 'Analyzing…' : 'Analyze again'}
      </button>
      {errorMessage ? (
        <p className={styles.error} role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
