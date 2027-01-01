import type { Attachment } from '@mri/shared';
import { splitByQuotes } from '../../lib/quotes.ts';
import styles from './AnnotatedText.module.css';

interface AnnotatedBlockProps {
  text: string;
  quotes: string[];
  activeQuotes: Set<number>;
  markIdPrefix: string;
}

function AnnotatedBlock({ text, quotes, activeQuotes, markIdPrefix }: AnnotatedBlockProps) {
  if (!text) return null;
  const segments = splitByQuotes(text, quotes);
  const seen = new Set<number>();

  return (
    <p className={styles.text} dir="auto">
      {segments.map((segment, index) => {
        if (segment.quote === null) {
          return <span key={index}>{segment.text}</span>;
        }
        const quoteIndex = segment.quote;
        const isFirst = !seen.has(quoteIndex);
        seen.add(quoteIndex);
        const isActive = activeQuotes.has(quoteIndex);
        return (
          <mark
            key={index}
            id={isFirst ? `${markIdPrefix}-${quoteIndex}` : undefined}
            className={`${styles.mark} ${isActive ? styles.markActive : ''}`}
          >
            {segment.text}
            {isFirst ? <sup className={styles.sup}>{quoteIndex + 1}</sup> : null}
          </mark>
        );
      })}
    </p>
  );
}

interface AnnotatedTextProps {
  body: string;
  attachments: Attachment[];
  quotes: string[];
  activeQuotes: Set<number>;
}

export function AnnotatedText({ body, attachments, quotes, activeQuotes }: AnnotatedTextProps) {
  return (
    <div className={styles.paper}>
      <h2 className={styles.heading}>Original email</h2>
      <AnnotatedBlock
        text={body}
        quotes={quotes}
        activeQuotes={activeQuotes}
        markIdPrefix="quote-body"
      />
      {attachments.map((attachment, index) => (
        <div key={`${attachment.filename}-${index}`} className={styles.attach}>
          <h3 className={styles.heading}>{attachment.filename}</h3>
          <AnnotatedBlock
            text={attachment.extractedText || 'No readable text extracted from this attachment.'}
            quotes={quotes}
            activeQuotes={activeQuotes}
            markIdPrefix={`quote-att-${index}`}
          />
        </div>
      ))}
    </div>
  );
}
