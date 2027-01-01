import type { Email, Signal } from '@mri/shared';
import { addressOf, domainOf } from './text.ts';

const PERSONAL = new Set([
  'gmail.com', 'googlemail.com', 'fastmail.com', 'outlook.com', 'hotmail.com', 'live.com',
  'yahoo.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'walla.co.il',
]);

const distance = (a: string, b: string): number => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length]!;
};

const unfake = (s: string) =>
  s.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/0/g, 'o').replace(/[1|]/g, 'l').replace(/5/g, 's');

const isSameOrSub = (domain: string, trusted: string) => domain === trusted || domain.endsWith(`.${trusted}`);

/** Returns the trusted domain being imitated, or null. */
export const lookalikeOf = (domain: string, trustedDomains: string[]): string | null => {
  const d = domain.toLowerCase();
  if (trustedDomains.some((t) => isSameOrSub(d, t))) return null;
  // Every label except the TLD, split on hyphens: "arclne-corp.com" → ["arclne", "corp"].
  const words = d.split('.').slice(0, -1).flatMap((l) => l.split('-')).filter((w) => w.length >= 4);
  for (const t of trustedDomains) {
    const brand = t.split('.')[0]!;
    const limit = brand.length >= 9 ? 2 : 1;
    if (words.some((w) => distance(w, brand) <= limit || unfake(w) === unfake(brand))) return t;
  }
  return null;
};

/** Finds links, including defanged ones (hxxp, [.]). Returns host names. */
export const linkHosts = (text: string): string[] => {
  const live = text.replace(/\[\.\]|\(\.\)/g, '.');
  return [...new Set([...live.matchAll(/h(?:tt|xx)ps?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]!.toLowerCase().replace(/\.$/, '')))];
};

export const isPersonalMailbox = (address: string) => PERSONAL.has(domainOf(address) ?? '');

export const computeSignals = (email: Email, trustedDomains: string[]): Signal[] => {
  const out: Signal[] = [];
  const trusted = (a: string) => trustedDomains.some((t) => isSameOrSub(domainOf(a) ?? '', t));
  const senderDomain = email.from ? domainOf(email.from) : null;

  if (email.from && senderDomain) {
    const imitated = lookalikeOf(senderDomain, trustedDomains);
    if (imitated) out.push({ code: 'lookalike_sender_domain', detail: `${senderDomain} imitates ${imitated}` });
    else if (!trusted(email.from)) out.push({ code: 'external_sender', detail: `${addressOf(email.from)} is outside the company` });
  }
  const text = [email.subject ?? '', email.body, ...email.attachments.map((a) => a.extractedText)].join('\n');
  for (const host of linkHosts(text)) {
    const imitated = lookalikeOf(host, trustedDomains);
    if (imitated) out.push({ code: 'lookalike_link_domain', detail: `Link to ${host} imitates ${imitated}` });
  }
  if (email.from && trusted(email.from)) {
    for (const to of email.to.filter((a) => domainOf(a) && !trusted(a))) {
      out.push(isPersonalMailbox(to)
        ? { code: 'personal_mailbox_recipient', detail: `Sent from a company address to the personal mailbox ${addressOf(to)}` }
        : { code: 'external_recipient', detail: `Sent outside the company to ${addressOf(to)}` });
    }
  }
  return out;
};
