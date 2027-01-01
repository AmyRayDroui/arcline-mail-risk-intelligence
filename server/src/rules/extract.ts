import type { Email, ExtractionDraft, Fact } from '@mri/shared';
import { AMOUNT_RE, sentences } from '../signals/text.ts';
import { CUES } from './cues.ts';

const DATE_RE = /\b(?:\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|June?|July?|Aug|Sept?|Oct|Nov|Dec)[a-z]*\.? \d{1,2}(?:-\d{1,2})?(?:, \d{4})?|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day(?: morning| afternoon| evening)?|in \d+ (?:days?|hours?|weeks?))\b/g;
const REF_RE = /(?:#\s?)?\b[A-Z]{2,5}-\d{3,}\b/g;
const LINK_RE = /h(?:tt|xx)ps?:\/\/[^\s<>"')]+/gi;
const ASK_RE = /\b(please|need (you|finance|someone|to)|could you|can you|let (us|me) know|verify|reach out|use the)\b/i;
const NEGATED_ASK = /no action needed/i;
// Title-case words that are not names.
const NOT_NAME = /^(Hi|Hello|Hey|Dear|Thank|Thanks|Please|Note|The|This|That|We|You|If|It|Our|Your|Re|Fwd|Internal|Confidential|Office|Labor|Independence|Standard|Summer|Amount|Previous|New|Terms|Payment|Invoice|Finance|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/;

const uniqueBy = <T>(items: T[], key: (t: T) => string) => [...new Map(items.map((i) => [key(i), i])).values()];
/** The same cue often repeats in one text; the clause around a match says what it means. */
const around = (s: string, i: number, len: number) => s.slice(Math.max(0, i - 45), i + len + 20).trim();

export const rulesExtract = (email: Email): ExtractionDraft => {
  const parts = [
    { source: 'subject', text: email.subject ?? '' },
    { source: 'body', text: email.body },
    ...email.attachments.map((a) => ({ source: a.filename, text: a.extractedText })),
  ];
  const facts: Fact[] = [];
  const passages: ExtractionDraft['notablePassages'] = [];
  const organizations: string[] = [];
  const people: ExtractionDraft['people'] = [];

  for (const { source, text } of parts) {
    const at = source === 'subject' ? 'body' : source;
    for (const s of sentences(text)) {
      const push = (kind: Fact['kind'], re: RegExp) => {
        for (const m of s.matchAll(re)) facts.push({ kind, value: m[0].trim().replace(/[.,]$/, ''), meaning: around(s, m.index, m[0].length), source: at });
      };
      push('amount', AMOUNT_RE);
      push('date', DATE_RE);
      push('reference', REF_RE);
      push('link', LINK_RE);
      for (const m of s.matchAll(/\b(new[^.]{0,30})?(routing (?:number )?(\d{9}))|\baccount ending (?:in )?(\d{4})/gi)) {
        const isNew = /new/i.test(s.slice(0, m.index + m[0].length));
        facts.push(m[3]
          ? { kind: 'account', value: m[2]!, meaning: 'routing number', source: at }
          : { kind: 'account', value: m[0], meaning: isNew ? 'new payment account' : 'payment account on file', source: at });
      }
      const hit = CUES.filter((c) => c.re.test(s));
      if (hit.length) passages.push({ quote: s, why: hit.map((c) => c.why).join('; ') });
      for (const m of s.matchAll(/\b((?:[A-Z][a-z]+ ){1,2}(?:Inc|Corp|Ltd|LLC|Industries|Group|Holdings|Bank))\b\.?/g)) organizations.push(m[1]!);
      for (const m of s.matchAll(/\b([A-Z][a-z]{3,}) (?:deal|acquisition|merger|takeover)\b/g)) if (!NOT_NAME.test(m[1]!)) organizations.push(m[1]!);
      for (const m of s.matchAll(/\b(CEO|CFO|CTO|COO|director|manager),? ([A-Z][a-z]+ [A-Z][a-z]+)\b/g)) people.push({ name: m[2]!, role: m[1]! });
    }
    const greeted = text.match(/^(?:Hey|Hi|Hello|Dear) ([A-Z][a-z]+),/);
    if (greeted?.[1] && !NOT_NAME.test(greeted[1])) people.push({ name: greeted[1], role: 'recipient' });
    const signed = text.match(/[-–—]\s?([A-Z][a-z]+)\s*$/);
    if (signed?.[1]) people.push({ name: signed[1], role: 'signs the email' });
  }

  const bodySentences = sentences(email.body);
  const first = bodySentences.find((s) => s.length > 25) ?? bodySentences[0] ?? '';
  return {
    sender: email.from, recipients: email.to, date: email.date, subject: email.subject,
    summary: first ? `${email.subject ? `"${email.subject}". ` : ''}${first.slice(0, 220)}` : 'The email has no readable text.',
    asks: bodySentences.filter((s) => ASK_RE.test(s) && !NEGATED_ASK.test(s)).slice(0, 4)
      .map((action) => ({ action, deadline: action.match(/before [^.,]+|by [A-Z][^.,]+|in \d+ (?:days|hours)|today|immediately/)?.[0] ?? null })),
    facts: uniqueBy(facts, (f) => `${f.kind}|${f.value}|${f.source}`),
    people: uniqueBy(people, (p) => p.name),
    organizations: [...new Set(organizations)],
    locations: [],
    notablePassages: uniqueBy(passages, (p) => p.quote).slice(0, 8),
    attachmentSummaries: email.attachments.map((a) => ({ filename: a.filename, summary: sentences(a.extractedText)[0]?.slice(0, 200) ?? 'No readable text.' })),
  };
};
