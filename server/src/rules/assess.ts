import type { Assertion, EntityDraft, Extraction, RelationType, RiskDraft, RiskLevel, RiskTag } from '@mri/shared';
import { domainOf, parseAmount } from '../signals/text.ts';
import { CUES, cuesIn } from './cues.ts';

/** Same contract as Agent B: sees only the Extraction. */
export const rulesAssess = (x: Extraction, companyName: string): RiskDraft => {
  const signal = (code: string) => x.signals.some((s) => s.code === code);
  const cues = cuesIn([x.subject ?? '', ...x.notablePassages.map((p) => p.quote)].join('\n'));
  const cue = (...ids: string[]) => ids.some((i) => cues.has(i));
  const tags = new Set<RiskTag>(CUES.filter((c) => cues.has(c.id)).flatMap((c) => c.tags));
  const reasons: string[] = [];
  let score = 0; // 1 low, 2 medium, 3+ high
  const flag = (points: number, reason: string, ...t: RiskTag[]) => { score = Math.max(score, points); reasons.push(reason); t.forEach((i) => tags.add(i)); };

  const fake = signal('lookalike_sender_domain');
  const confidential = x.attachmentSummaries.some((a) => /confidential|internal/i.test(`${a.filename} ${a.summary}`));

  if (cue('threat')) flag(3, 'The sender uses threatening language.');
  if (cue('undisclosed') && cue('trading')) flag(3, 'The email suggests trading before news is public.', 'mnpi-risk');
  if (fake) flag(2, `The sender's domain imitates a trusted one (${domainOf(x.sender ?? '')}).`, 'lookalike-domain', 'impersonation');
  if (fake && cue('transfer', 'credentials', 'payment_change')) {
    flag(3, cue('credentials') ? 'It asks the reader to confirm a login.' : 'It asks for money to be moved.', cue('credentials') ? 'phishing' : 'financial-anomaly');
  } else if (cue('transfer') && cue('secrecy')) flag(3, 'It asks for a transfer and for secrecy.', 'financial-anomaly');
  if (signal('personal_mailbox_recipient') && (confidential || cue('taking_data'))) {
    flag(3, 'Internal material went to a personal mailbox.', 'data-exfiltration', 'insider-threat');
  }
  if (cue('payment_change')) {
    flag(2, 'The payment details have changed.');
    const billed = x.facts.filter((f) => f.kind === 'amount').map((f) => ({ v: parseAmount(f.value)?.value ?? 0, old: /previous/i.test(f.meaning) }));
    const all = [...new Set(billed.map((b) => b.v))].filter((v) => v > 0).sort((a, b) => b - a);
    if (all.length >= 2 && all[0]! >= 2.5 * all[1]!) flag(3, `The largest amount is ${(all[0]! / all[1]!).toFixed(1)} times the next largest one.`, 'financial-anomaly');
  }
  if (cue('allegation')) flag(2, 'The author reports suspected misconduct. This is a claim, not a finding.', 'whistleblower-report');
  if (cue('injection')) flag(2, 'The text tries to instruct the AI reviewer.');
  if (score === 0 && cue('credentials') && signal('external_sender')) flag(2, 'An outside sender asks the reader to confirm a login.', 'phishing');
  if (score === 0 && cue('secrecy', 'destroy')) flag(2, 'The sender asks to keep the message hidden.');
  if (score === 0 && cue('urgency') && signal('external_sender')) flag(1, 'An outside sender presses for a quick reply.');

  if (score >= 2 && cue('urgency')) reasons.push('It presses for a quick reaction.');
  if (score >= 2 && cue('secrecy') && !reasons.some((r) => /secre|hidden/.test(r))) reasons.push('It asks the reader to keep it hidden.');

  const level: RiskLevel = score >= 3 ? 'high' : score === 2 ? 'medium' : score === 1 ? 'low' : 'none';
  if (level === 'none') tags.clear();

  // Entities and relationships
  const entities: EntityDraft[] = [];
  const ref = (type: EntityDraft['type'], name: string, identifier: string | null = null, detail: string | null = null): string => {
    const old = entities.find((e) => e.type === type && e.name === name);
    if (old) return old.ref;
    const r = `e${entities.length + 1}`;
    entities.push({ ref: r, type, name, identifier, detail });
    return r;
  };
  const relationships: RiskDraft['relationships'] = [];
  const link = (from: string | undefined, type: RelationType, to: string | undefined, assertion: Assertion = 'stated', label: string | null = null) => {
    if (from && to) relationships.push({ from, type, to, assertion, label });
  };

  const senderRef = x.sender ? ref('person', x.sender, x.sender) : ref('person', 'Unknown sender');
  const companyDomain = !fake && !signal('external_sender') && x.sender;
  const recipient = x.recipients[0] ? ref('person', x.recipients[0], x.recipients[0]) : undefined;
  if (companyDomain) link(senderRef, 'employed_by', ref('organization', companyName), 'inferred');
  const orgs = x.organizations.map((o) => ref('organization', o));
  const vendor = signal('external_sender') ? orgs[0] : undefined;
  if (vendor) link(senderRef, 'employed_by', vendor, 'inferred');

  const amounts = x.facts.filter((f) => f.kind === 'amount');
  const top = [...amounts].sort((a, b) => (parseAmount(b.value)?.value ?? 0) - (parseAmount(a.value)?.value ?? 0))[0];
  for (const a of amounts) ref('amount', a.value, null, a.meaning);
  const accounts = x.facts.filter((f) => f.kind === 'account').map((f) => ({ f, r: ref('account', f.value, null, f.meaning) }));
  for (const f of x.facts.filter((g) => g.kind === 'reference')) link(senderRef, 'references', ref('reference', f.value));
  if (top && (cue('transfer') || vendor)) link(vendor ?? senderRef, 'requests_payment_from', recipient, 'stated', top.value);
  for (const a of amounts.slice(0, 5)) link(vendor ?? senderRef, 'involves_amount', ref('amount', a.value));
  for (const { f, r } of accounts) if (!/routing/.test(f.meaning)) link(vendor ?? senderRef, 'owns_account', r, 'stated', f.meaning);
  const now = accounts.find((a) => /new/.test(a.f.meaning));
  const before = accounts.find((a) => /on file/.test(a.f.meaning));
  link(now?.r, 'replaces_account', before?.r);
  const routing = accounts.find((a) => /routing/.test(a.f.meaning));
  link((now ?? before)?.r, 'held_at', routing?.r);
  const letters = (a: string | undefined) => (a?.split('@')[0] ?? '').replace(/[^a-z]|private|personal/gi, '').toLowerCase();
  if (x.sender && letters(x.sender).length > 4 && letters(x.sender) === letters(x.recipients[0])) link(senderRef, 'same_person_as', recipient, 'inferred');
  if (cue('threat')) link(senderRef, 'threatens', recipient);
  if (cue('credentials') && score > 0) link(senderRef, 'requests_credentials_from', recipient);
  if (tags.has('mnpi-risk') || tags.has('data-exfiltration')) {
    link(senderRef, 'discloses_to', recipient);
    for (const o of orgs) link(senderRef, 'related_to', o, 'inferred', 'shares information about');
  }
  for (const p of x.people) {
    if (p.role === 'recipient') continue;
    const r = ref('person', p.name, null, p.role);
    if (p.role === 'signs the email') { if (fake) link(senderRef, 'claims_to_be', r); }
    else {
      link(r, 'employed_by', ref('organization', companyName), 'inferred', p.role);
      if (cue('allegation')) link(senderRef, 'alleges_misconduct_by', r, 'alleged');
    }
  }

  return {
    risk: {
      level,
      rationale: reasons.length ? reasons.join(' ') : 'No warning signs were found in the text, addresses or links.',
      tags: [...tags],
      evidence: level === 'none' ? [] : x.notablePassages.slice(0, 4).map((p) => p.quote),
    },
    entities, relationships,
  };
};
