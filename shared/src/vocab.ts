/**
 * Closed vocabularies. This is the ONLY place to add a tag, entity type or
 * relationship type: prompts, JSON schemas, validation and the UI legend all
 * read from these lists. The database stores them as plain TEXT, so adding a
 * value never needs a migration.
 */

export const RISK_LEVELS = ['none', 'low', 'medium', 'high'] as const;

export const RISK_TAGS = {
  urgency: 'Pressure to act fast or before a deadline',
  'secrecy-request': 'Asks the reader to hide something or bypass colleagues',
  'financial-anomaly': 'Unusual amount, payment or accounting movement',
  'payment-change': 'New or changed bank details',
  'impersonation': 'Sender pretends to be a known person or organization',
  'lookalike-domain': 'Domain imitates a trusted one',
  'credential-request': 'Asks for a password, login or identity check',
  phishing: 'Deceptive message meant to steal access or data',
  'data-exfiltration': 'Internal material sent outside the company',
  'insider-threat': 'Employee acting against the company',
  'mnpi-risk': 'Shares material non-public information',
  'evidence-destruction': 'Asks to delete or hide messages or records',
  'threat-language': 'Threat of harm, explicit or veiled',
  harassment: 'Abusive or intimidating language toward a person',
  'whistleblower-report': 'Reports suspected misconduct by someone else',
  'prompt-injection': 'Text tries to instruct the AI that reads it',
} as const satisfies Record<string, string>;

export const ENTITY_TYPES = {
  person: 'A human being',
  organization: 'Company, team, shared mailbox or deal target',
  amount: 'Money, with currency',
  account: 'Bank account or routing number',
  location: 'Physical place',
  reference: 'Invoice, contract, ticket or document identifier',
} as const satisfies Record<string, string>;

export const RELATION_TYPES = {
  emailed: 'sender wrote to recipient (added by code, never by the model)',
  employed_by: 'person works for organization',
  part_of: 'team or shared mailbox belongs to organization',
  claims_to_be: 'person asserts an identity or role that is not verified',
  impersonates: 'sender imitates a real person or organization',
  requests_transfer_to: 'asks for money to be sent to the target',
  requests_payment_from: 'asks the target to pay',
  requests_credentials_from: 'asks the target for a login or identity check',
  involves_amount: 'subject is tied to an amount of money',
  owns_account: 'organization or person uses this bank account',
  held_at: 'bank account sits at the bank with this routing number',
  replaces_account: 'new account replaces the old account',
  discloses_to: 'passes internal or non-public information to the target',
  threatens: 'threatens the target',
  alleges_misconduct_by: 'accuses the target of wrongdoing',
  in_deal_with: 'contract, renewal, acquisition or supplier relationship',
  references: 'mentions a document, invoice or contract',
  located_in: 'entity is at a location',
  same_person_as: 'two identities appear to be one person',
  related_to: 'any other relationship; explain it in the label',
} as const satisfies Record<string, string>;

/** Is the relationship a fact in the email, a claim by its author, or our reading? */
export const ASSERTIONS = ['stated', 'alleged', 'inferred'] as const;

export const SIGNAL_CODES = [
  'lookalike_sender_domain',
  'lookalike_link_domain',
  'external_sender',
  'external_recipient',
  'personal_mailbox_recipient',
] as const;

export type RiskLevel = (typeof RISK_LEVELS)[number];
export type RiskTag = keyof typeof RISK_TAGS;
export type EntityType = keyof typeof ENTITY_TYPES;
export type RelationType = keyof typeof RELATION_TYPES;
export type Assertion = (typeof ASSERTIONS)[number];
export type SignalCode = (typeof SIGNAL_CODES)[number];

export const keysOf = <T extends Record<string, string>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
