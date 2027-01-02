import type { Analysis, Email, Signal } from '@mri/shared';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const displaySender = (from: string | null): string => (from && from.trim() ? from : 'No sender');
export const displaySubject = (subject: string | null): string => (subject && subject.trim() ? subject : 'No subject');

export function formatShortDate(iso: string | null): string {
  if (!iso) return 'No date';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'No date';
  return `${date.getUTCDate()} ${MONTHS_SHORT[date.getUTCMonth()]}`;
}

export function formatDetailDate(iso: string | null): string {
  if (!iso) return 'No date';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'No date';
  const day = date.getUTCDate();
  const month = MONTHS_LONG[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${hours}:${minutes} UTC`;
}

export function evidenceSource(email: Email, quote: string): string {
  const q = quote.trim();
  if (q && email.subject?.includes(q)) return 'Subject';
  if (q && email.body.includes(q)) return 'Email body';
  const attachment = email.attachments.find((a) => q && a.extractedText.includes(q));
  if (attachment) return `Attachment: ${attachment.filename}`;
  return 'Not found in the email text';
}

export function raisedReason(analysis: Analysis): string | null {
  const { assessment, extraction } = analysis;
  if (!assessment.raisedFrom) return null;

  const lookalike: Signal | undefined = extraction.signals.find(
    (s) => s.code === 'lookalike_sender_domain' || s.code === 'lookalike_link_domain',
  );
  if (lookalike) {
    return lookalike.detail.endsWith('.') ? lookalike.detail : `${lookalike.detail}.`;
  }
  if (assessment.tags.includes('prompt-injection')) {
    return 'The text tries to instruct the AI that reads it.';
  }
  if (assessment.tags.includes('lookalike-domain')) {
    return "The sender's domain imitates a trusted domain.";
  }
  return 'Automated safety checks flagged this email.';
}

export function fallbackReasonText(analysis: Analysis): string | null {
  const reasons = analysis.stages
    .filter((stage) => stage.engine === 'rules')
    .map((stage) => stage.fallbackReason?.trim())
    .filter((reason): reason is string => Boolean(reason));
  if (reasons.length === 0) return null;
  return [...new Set(reasons)].join(' ');
}

export function modelNameOf(analysis: Analysis): string | null {
  const stage = analysis.stages.find((s) => s.engine === 'llm' && s.model);
  return stage?.model ?? null;
}

export function engineSummaryText(analysis: Analysis): string {
  const fallback = fallbackReasonText(analysis);
  const allRules = analysis.stages.every((s) => s.engine === 'rules');
  const anyRules = analysis.stages.some((s) => s.engine === 'rules');
  const model = modelNameOf(analysis);

  if (allRules) {
    const clean = fallback ? fallback.replace(/\.$/, '') : 'the AI model was unavailable';
    return `Read by the built-in rules because ${clean}.`;
  }
  if (anyRules) {
    const clean = fallback ? fallback.replace(/\.$/, '') : 'the AI model did not finish';
    return `Partly read by the built-in rules because ${clean}.`;
  }
  return `Read by ${model ?? 'the AI model'}.`;
}
