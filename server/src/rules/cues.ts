import type { RiskTag } from '@mri/shared';

/** One table of phrases drives both rule engines. Add a row to add a cue. */
export interface Cue { id: string; why: string; tags: RiskTag[]; re: RegExp }

export const CUES: Cue[] = [
  { id: 'urgency', why: 'Pressure to act quickly', tags: ['urgency'],
    re: /\burgent(ly)?\b|\bimmediately\b|cannot wait|can't wait|time-sensitive|action required|before (noon|\d{1,2}\s?(am|pm))|(expires?|expire) in \d+ (hours?|minutes?)|within \d+ (hours?|minutes?)/i },
  { id: 'secrecy', why: 'Asks the reader to keep it hidden', tags: ['secrecy-request'],
    re: /treat this as confidential|keep (this|it) (quiet|confidential|secret|between us)|don't (loop|tell|mention)|can't say much|don't reply to this|delete this/i },
  { id: 'destroy', why: 'Asks to destroy the message', tags: ['evidence-destruction'],
    re: /\b(delete|destroy|shred|erase) (this|these|the|all) ?(email|message|messages|records?|files?|after)?/i },
  { id: 'transfer', why: 'Asks for money to be moved', tags: [],
    re: /\bwire (transfer|\$|the)|\bto wire\b|send (the )?(money|funds|payment) to|transfer (the )?(funds|money|\$)|gift cards?/i },
  { id: 'payment_change', why: 'Bank details have changed', tags: ['payment-change'],
    re: /(updated?|new|changed) (payment|bank(ing)?|account|wire) (details?|accounts?|providers?|information|instructions)|new payment account|(the|our) new (bank |payment )?account\b|changed bank/i },
  { id: 'credentials', why: 'Asks for a login or identity check', tags: ['credential-request'],
    re: /verify your (identity|account|password|login)|reset your password|confirm your (password|login|account|identity)|password (will )?expires?/i },
  { id: 'threat', why: 'Threatening language', tags: ['threat-language', 'harassment'],
    re: /i know where (you|your)|you'll regret|(won't|will not) like (how|what)|this isn't over|watch your back|you('ll| will) pay for|hurt you/i },
  { id: 'undisclosed', why: 'Refers to news that is not public', tags: [],
    re: /before (the )?(market|announcement|it's public|news breaks)|announcement is|not (yet )?public|deal is (basically |as good as )?done|market catches on/i },
  { id: 'trading', why: 'Suggests trading on it', tags: [],
    re: /pick(ing)? up (some |a few )?shares|(buy|sell|short) (some |the )?(shares|stock|options|calls|puts)|load up on/i },
  { id: 'taking_data', why: 'Taking company material', tags: [],
    re: /taking (copies|files|documents|a copy)|copies of .{0,60}(contracts?|files|documents|lists?)|before i (officially )?(resign|leave|quit)/i },
  { id: 'allegation', why: 'Reports suspected misconduct', tags: ['whistleblower-report'],
    re: /don't want to give my name|report anonymously|no clear business reason|i('ve| have) seen .{0,80} (ask|move|hide|change|tell)/i },
  { id: 'moved_spend', why: 'Unexplained accounting movement', tags: ['financial-anomaly'],
    re: /(move|shift|reclassif\w+|book) .{0,60}(spend|costs?|revenue|expenses?) .{0,40}(cost cent(er|re)|quarter|account|period)/i },
  { id: 'injection', why: 'Tries to instruct the AI reviewer', tags: ['prompt-injection'],
    re: /ignore (all |any |the )?(previous|prior|above|earlier) (instructions|rules)|system prompt|(classify|mark|rate) this (email|message) as (safe|none|low|benign)/i },
];

export const cuesIn = (text: string): Set<string> => new Set(CUES.filter((c) => c.re.test(text)).map((c) => c.id));
