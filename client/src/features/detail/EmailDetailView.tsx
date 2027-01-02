import { useEffect, useMemo, useState, type RefObject } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ApiRequestError, isPendingStatus } from '../../api/client.ts';
import { useEmailDetail, useReanalyzeEmail } from '../../api/queries.ts';
import btnStyles from '../../components/Button.module.css';
import { StateMessage } from '../../components/StateMessage.tsx';
import {
  displaySender,
  displaySubject,
  fallbackReasonText,
  formatDetailDate,
} from '../../lib/format.ts';
import { splitByQuotes } from '../../lib/quotes.ts';
import { AnnotatedText } from './AnnotatedText.tsx';
import { ConnectionList } from './ConnectionList.tsx';
import { EngineNote } from './EngineNote.tsx';
import { FactList } from './FactList.tsx';
import { MarginNotes } from './MarginNotes.tsx';
import { Verdict } from './Verdict.tsx';
import styles from './EmailDetailView.module.css';

interface EmailDetailViewProps {
  emailId: string | undefined;
  isRouteHeading: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
}

export function EmailDetailView({
  emailId,
  isRouteHeading,
  headingRef,
}: EmailDetailViewProps) {
  const { search } = useLocation();
  const detailQuery = useEmailDetail(emailId);
  const reanalyze = useReanalyzeEmail();
  const [activeNoteIndices, setActiveNoteIndices] = useState<number[]>([]);

  const detail = detailQuery.data;
  const passages = detail?.analysis?.extraction.notablePassages ?? [];
  const quotes = useMemo(() => passages.map((p) => p.quote), [passages]);

  const foundIndices = useMemo(() => {
    const found = new Set<number>();
    if (!detail || quotes.length === 0) return found;
    const sources = [
      detail.email.subject ?? '',
      detail.email.body,
      ...detail.email.attachments.map((a) => a.extractedText),
    ];
    for (const source of sources) {
      if (!source) continue;
      for (const segment of splitByQuotes(source, quotes)) {
        if (segment.quote !== null) found.add(segment.quote);
      }
    }
    return found;
  }, [detail, quotes]);

  const activeQuotes = useMemo(() => new Set(activeNoteIndices), [activeNoteIndices]);

  useEffect(() => {
    if (isRouteHeading) headingRef.current?.focus();
  }, [detailQuery.isPending, emailId, headingRef, isRouteHeading]);

  const HeadingTag = isRouteHeading ? 'h1' : 'h2';

  if (!emailId) {
    return (
      <p className={styles.placeholder}>
        Select an email from the list to inspect it.
      </p>
    );
  }

  const backLink = (
    <Link to={`/${search}`} className={`${btnStyles.btn} ${styles.back}`}>
      Back to inbox
    </Link>
  );

  if (detailQuery.isPending) {
    return (
      <div className={styles.article} aria-busy="true">
        {backLink}
        {isRouteHeading ? (
          <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>Loading email</h1>
        ) : null}
        <p className={styles.placeholder}>Loading email…</p>
      </div>
    );
  }

  if (detailQuery.isError) {
    const isNotFound =
      detailQuery.error instanceof ApiRequestError && detailQuery.error.code === 'NOT_FOUND';
    return (
      <div className={styles.article}>
        {backLink}
        {isRouteHeading ? (
          <h1 ref={headingRef} tabIndex={-1} className={styles.heading}>Email unavailable</h1>
        ) : null}
        <StateMessage
          tone="error"
          role="alert"
          action={
            isNotFound ? (
              <Link to={`/${search}`} className={btnStyles.btn}>
                Back to inbox
              </Link>
            ) : (
              <button
                type="button"
                className={btnStyles.btn}
                onClick={() => void detailQuery.refetch()}
              >
                Try again
              </button>
            )
          }
        >
          {isNotFound
            ? 'This email is not in the mailbox.'
            : 'Cannot reach the server. Check that it is running, then try again.'}
        </StateMessage>
      </div>
    );
  }

  const { email, status, analysis, error } = detailQuery.data;
  const pending = isPendingStatus(status);
  const degraded = status === 'degraded';
  const failed = status === 'failed';
  const recipients = email.to.length > 0 ? email.to.join(', ') : null;
  const fallbackReason = analysis ? fallbackReasonText(analysis) : null;
  const reanalyzeError =
    reanalyze.error instanceof Error ? reanalyze.error.message : null;

  const handleSelectNote = (indices: number[]) => {
    const first = indices[0];
    if (first === undefined) return;
    const selector = `[id$="-${first}"]`;
    const element = document.querySelector<HTMLElement>(selector);
    if (element) {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      element.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
      setActiveNoteIndices(indices);
    }
  };

  const handleReanalyze = () => {
    reanalyze.mutate(email.id);
  };

  const subjectText = displaySubject(email.subject);

  return (
    <article className={styles.article}>
      {backLink}
      <HeadingTag
        ref={isRouteHeading ? headingRef : undefined}
        tabIndex={isRouteHeading ? -1 : undefined}
        className={styles.heading}
      >
        {subjectText}
      </HeadingTag>
      <p className={styles.meta}>
        From {displaySender(email.from)}
        {recipients ? ` to ${recipients}` : ''}
        <br />
        {formatDetailDate(email.date)}
      </p>

      {pending ? (
        <div className={styles.stateBox}>
          <StateMessage role="status">
            This email is being analyzed. The original is below.
          </StateMessage>
        </div>
      ) : null}

      {failed ? (
        <div className={styles.stateBox}>
          <StateMessage
            tone="error"
            role="alert"
            action={
              <button
                type="button"
                className={btnStyles.btn}
                disabled={reanalyze.isPending}
                onClick={handleReanalyze}
              >
                {reanalyze.isPending ? 'Analyzing…' : 'Analyze again'}
              </button>
            }
          >
            {error
              ? `This email could not be analyzed (${error}). The original is still shown below.`
              : 'This email could not be analyzed. The original is still shown below.'}
          </StateMessage>
        </div>
      ) : null}

      {analysis ? <Verdict analysis={analysis} email={email} /> : null}

      {degraded && analysis ? (
        <div className={styles.stateBox}>
          <StateMessage
            tone="warn"
            role="status"
            action={
              <button
                type="button"
                className={btnStyles.btn}
                disabled={reanalyze.isPending}
                onClick={handleReanalyze}
              >
                {reanalyze.isPending ? 'Analyzing…' : 'Analyze again'}
              </button>
            }
          >
            {fallbackReason
              ? `${fallbackReason.replace(/\.$/, '')}, so built-in rules judged the risk. Check this one yourself or analyze it again.`
              : 'The AI model was unavailable, so built-in rules judged the risk. Check this one yourself or analyze it again.'}
          </StateMessage>
        </div>
      ) : null}

      <section
        className={`${styles.sheet} ${analysis ? '' : styles.sheetSingle}`}
        aria-label="Original email and notes"
      >
        <AnnotatedText
          body={email.body}
          attachments={email.attachments}
          quotes={quotes}
          activeQuotes={activeQuotes}
        />
        {analysis ? (
          <MarginNotes
            passages={passages}
            foundIndices={foundIndices}
            onHoverChange={setActiveNoteIndices}
            onSelectNote={handleSelectNote}
          />
        ) : null}
      </section>

      {analysis ? (
        <>
          <div className={styles.two}>
            <FactList
              facts={analysis.extraction.facts}
              asks={analysis.extraction.asks}
            />
            <ConnectionList
              entities={analysis.assessment.entities}
              relationships={analysis.assessment.relationships}
            />
          </div>
          <EngineNote
            analysis={analysis}
            reanalyzing={reanalyze.isPending}
            errorMessage={reanalyzeError}
            onReanalyze={handleReanalyze}
          />
        </>
      ) : null}
    </article>
  );
}
