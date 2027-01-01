import type { Passage } from '@mri/shared';
import styles from './MarginNotes.module.css';

export interface GroupedNote {
  why: string;
  indices: number[];
  firstMissingQuote: string | null;
}

interface MarginNotesProps {
  passages: Passage[];
  foundIndices: Set<number>;
  onHoverChange: (indices: number[]) => void;
  onSelectNote: (indices: number[]) => void;
}

export function MarginNotes({
  passages,
  foundIndices,
  onHoverChange,
  onSelectNote,
}: MarginNotesProps) {
  const groups: GroupedNote[] = [];
  const byWhy = new Map<string, GroupedNote>();

  passages.forEach((passage, index) => {
    const key = passage.why.trim().toLowerCase();
    const existing = byWhy.get(key);
    const isMissing = !foundIndices.has(index);
    if (existing) {
      existing.indices.push(index);
      if (isMissing && !existing.firstMissingQuote) {
        existing.firstMissingQuote = passage.quote;
      }
      return;
    }
    const next: GroupedNote = {
      why: passage.why,
      indices: [index],
      firstMissingQuote: isMissing ? passage.quote : null,
    };
    byWhy.set(key, next);
    groups.push(next);
  });

  return (
    <aside className={styles.margin} aria-label="Notes on the original">
      <h2 className={styles.heading}>Why it stands out</h2>
      {groups.length === 0 ? (
        <p className={styles.empty}>No passages stood out.</p>
      ) : (
        <ol className={styles.list}>
          {groups.map((group) => {
            const label = group.indices.map((i) => i + 1).join(', ');
            return (
              <li key={`${label}-${group.why}`}>
                <button
                  type="button"
                  className={styles.itemButton}
                  onMouseEnter={() => onHoverChange(group.indices)}
                  onMouseLeave={() => onHoverChange([])}
                  onFocus={() => onHoverChange(group.indices)}
                  onBlur={() => onHoverChange([])}
                  onClick={() => onSelectNote(group.indices)}
                >
                  <b className={styles.numbers}>{label}</b>
                  <span className={styles.why}>
                    {group.why}
                    {group.firstMissingQuote ? (
                      <span className={styles.missing}>
                        Quote not matched verbatim: “{group.firstMissingQuote}”
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
