import type { Assessment, Email, Entity, EntityDraft, Extraction, ExtractionDraft, Relationship, RiskDraft, RiskLevel, Signal } from '@mri/shared';
import { RISK_LEVELS } from '@mri/shared';
import { addressOf, contains, domainOf, parseAmount } from '../signals/text.ts';

/** Both engines (model and rules) pass through here, so the guarantees are the same. */

const emailText = (e: Email) => [e.subject ?? '', e.body, ...e.attachments.map((a) => a.extractedText)].join('\n');

export const finalizeExtraction = (draft: ExtractionDraft, email: Email, signals: Signal[]) => {
  const warnings: string[] = [];
  const text = emailText(email);
  const grounded = <T>(items: T[], quote: (t: T) => string, what: string) =>
    items.filter((i) => contains(text, quote(i)) || (warnings.push(`Dropped ${what} not found in the email: "${quote(i).slice(0, 60)}"`), false));

  const extraction: Extraction = {
    ...draft,
    emailId: email.id,
    // Real headers always beat the model's reading of them.
    sender: email.from ?? draft.sender,
    recipients: email.to.length ? email.to : draft.recipients,
    date: email.date ?? draft.date,
    subject: email.subject ?? draft.subject,
    facts: grounded(draft.facts, (f) => f.value, 'fact'),
    notablePassages: grounded(draft.notablePassages, (p) => p.quote, 'quote'),
    signals,
  };
  return { extraction, warnings };
};

const slug = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ORG_SUFFIX = /\b(inc|corp|corporation|ltd|limited|llc|llp|plc|gmbh|co)\b/g;

/** US routing numbers have nine digits and a checksum. */
const isRouting = (digits: string, name: string) =>
  digits.length === 9 && (/rout|aba/i.test(name)
    || [...digits].reduce((sum, d, i) => sum + Number(d) * [3, 7, 1][i % 3]!, 0) % 10 === 0);

/** Two mentions of the same thing in different emails must produce the same key. */
export const entityKey = (e: Pick<EntityDraft, 'type' | 'name' | 'identifier'>): string => {
  const id = e.identifier?.trim() || null;
  switch (e.type) {
    case 'person': {
      const mail = [id, e.name].find((v) => v?.includes('@'));
      return `person:${mail ? addressOf(mail) : slug(e.name)}`;
    }
    case 'organization': {
      const mail = [id, e.name].find((v) => v?.includes('@'));
      return `organization:${mail ? addressOf(mail) : slug(e.name).replace(ORG_SUFFIX, '').replace(/\s+/g, ' ').trim() || slug(e.name)}`;
    }
    case 'amount': {
      const a = parseAmount(e.name);
      return a ? `amount:${a.currency}:${a.value}` : `amount:${slug(e.name)}`;
    }
    case 'account': {
      const digits = (id ?? e.name).replace(/\D/g, '') || e.name.replace(/\D/g, '');
      if (!digits) return `account:${slug(e.name)}`;
      return isRouting(digits, e.name) ? `account:routing:${digits}` : `account:${digits.slice(-4)}`;
    }
    case 'reference':
      return `reference:${e.name.toUpperCase().replace(/^.*?(?=[A-Z]*-?\d)/, '').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || slug(e.name)}`;
    case 'location':
      return `location:${slug(e.name)}`;
  }
};

const higher = (a: RiskLevel, b: RiskLevel) => (RISK_LEVELS.indexOf(a) >= RISK_LEVELS.indexOf(b) ? a : b);

const SHARED_MAILBOX = /^(all-?staff|everyone|hr|it|it-.+|billing|accounts?(-.+)?|finance(-.+)?|compliance|legal|info|support|help(desk)?|security(-.+)?|no-?reply|sales|office|team)$/;

/** A person for personal addresses, an organization for shared mailboxes. */
export const entityFromAddress = (raw: string): Entity => {
  const address = addressOf(raw);
  const local = address.split('@')[0] ?? address;
  const shared = SHARED_MAILBOX.test(local);
  const shown = raw.includes('<') ? raw.split('<')[0]!.replace(/"/g, '').trim() : '';
  const type = shared ? 'organization' : 'person';
  const name = shown || (shared ? address : /anonym/.test(local) ? 'Anonymous sender'
    : local.replace(/-(ceo|cfo|coo|cto)$/, '').split(/[._]/)
      .filter((p) => p && !/^(ext|external|private|personal|work)$/.test(p))
      .map((p) => (p.length === 1 ? `${p.toUpperCase()}.` : p[0]!.toUpperCase() + p.slice(1))).join(' '));
  return { key: `${type}:${address}`, type, name: name || address, detail: address };
};

export const finalizeAssessment = (draft: RiskDraft, extraction: Extraction, companyName: string, injected = false) => {
  const warnings: string[] = [];
  const has = (code: Signal['code']) => extraction.signals.some((s) => s.code === code);
  const entities = new Map<string, Entity>();
  const refToKey = new Map<string, string>();
  const noteText = JSON.stringify(extraction).replace(/\\"/g, '"');
  const digitsInNotes = noteText.replace(/[^\d]+/g, ' ');

  const sender = extraction.sender ? entityFromAddress(extraction.sender) : null;
  const recipients = extraction.recipients.filter((r) => r.includes('@')).map(entityFromAddress);
  for (const e of [sender, ...recipients]) if (e) entities.set(e.key, e);

  for (const d of draft.entities) {
    if (!d.name.trim()) continue;
    let key = entityKey(d);
    if (d.type === 'account') {
      const digits = key.split(':').pop()!;
      if (/^\d+$/.test(digits) && !digitsInNotes.includes(digits)) { warnings.push(`Dropped account not in the notes: ${d.name}`); continue; }
    }
    if (d.type === 'amount' && !contains(noteText, d.name)) {
      const same = extraction.facts.some((f) => f.kind === 'amount' && entityKey({ type: 'amount', name: f.value, identifier: null }) === key);
      if (!same) { warnings.push(`Dropped amount not in the notes: ${d.name}`); continue; }
    }
    // The model may call the sender's mailbox a person or an organization; keep one node per address.
    const address = key.includes('@') ? key.slice(key.indexOf(':') + 1) : null;
    const known = address ? [...entities.keys()].find((k) => k.endsWith(`:${address}`)) : undefined;
    if (known) key = known;
    refToKey.set(d.ref, key);
    const prev = entities.get(key);
    const modelName = d.name.includes('@') ? null : d.name.trim();
    if (!prev) entities.set(key, { key, type: d.type, name: d.name.trim(), detail: d.detail ?? d.identifier });
    else if (address && modelName) entities.set(key, { ...prev, name: modelName });
  }

  const senderIsFake = has('lookalike_sender_domain');
  const rels = new Map<string, Relationship>();
  const add = (r: Relationship) => {
    const id = `${r.fromKey}|${r.type}|${r.toKey}`;
    if (r.fromKey !== r.toKey && !rels.has(id)) rels.set(id, r);
  };
  if (sender) for (const r of recipients) add({ fromKey: sender.key, type: 'emailed', toKey: r.key, assertion: 'stated', label: null });

  for (const r of draft.relationships) {
    const fromKey = refToKey.get(r.from);
    const toKey = refToKey.get(r.to);
    if (!fromKey || !toKey) { warnings.push(`Dropped ${r.type} with an unknown entity`); continue; }
    if (r.type === 'emailed') continue;
    if (senderIsFake && (r.type === 'employed_by' || r.type === 'part_of') && fromKey === sender?.key) {
      warnings.push('Changed employed_by to impersonates: the sender domain is a lookalike');
      add({ fromKey, type: 'impersonates', toKey, assertion: 'inferred', label: r.label });
      continue;
    }
    // A mailbox is not an employee.
    const type = r.type === 'employed_by' && entities.get(fromKey)?.type === 'organization' ? 'part_of' : r.type;
    add({ fromKey, type, toKey, assertion: r.assertion, label: r.label });
  }

  if (senderIsFake && sender && ![...rels.values()].some((r) => r.type === 'impersonates')) {
    const org = [...entities.values()].find((e) => e.type === 'organization' && slug(e.name) === slug(companyName))
      ?? { key: entityKey({ type: 'organization', name: companyName, identifier: null }), type: 'organization' as const, name: companyName, detail: null };
    entities.set(org.key, org);
    add({ fromKey: sender.key, type: 'impersonates', toKey: org.key, assertion: 'inferred', label: domainOf(extraction.sender ?? '') });
  }

  // Code may raise the level when it has hard proof. It never lowers it.
  // The raw email was checked in code, so a tag missed by the model cannot drop the floor.
  const injectionRisk = injected || draft.risk.tags.includes('prompt-injection');
  const floor: RiskLevel = senderIsFake || has('lookalike_link_domain') || injectionRisk ? 'medium' : 'none';
  const level = higher(draft.risk.level, floor);
  const tags = new Set(draft.risk.tags);
  if (senderIsFake || has('lookalike_link_domain')) tags.add('lookalike-domain');
  if (injectionRisk) tags.add('prompt-injection');

  const evidence = draft.risk.evidence.filter((q) =>
    extraction.notablePassages.some((p) => contains(p.quote, q) || contains(q, p.quote)) || extraction.facts.some((f) => contains(q, f.value))
    || (warnings.push(`Dropped evidence not in the notes: "${q.slice(0, 60)}"`), false));

  const assessment: Assessment = {
    level,
    rationale: draft.risk.rationale,
    tags: [...tags],
    evidence: [...new Set(evidence)],
    raisedFrom: level === draft.risk.level ? null : draft.risk.level,
    entities: [...entities.values()],
    relationships: [...rels.values()],
  };
  return { assessment, warnings };
};
