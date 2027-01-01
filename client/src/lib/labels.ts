import type { Assertion, EntityType, RelationType, RiskLevel, RiskTag } from '@mri/shared';

/** Words the reader sees. Record<…> makes TypeScript fail if a value is missing. */
export const LEVEL_LABEL: Record<RiskLevel, string> = { high: 'High', medium: 'Medium', low: 'Low', none: 'None' };

export const TAG_LABEL: Record<RiskTag, string> = {
  urgency: 'Pressure to act fast',
  'secrecy-request': 'Asks for secrecy',
  'financial-anomaly': 'Unusual money movement',
  'payment-change': 'Changed bank details',
  impersonation: 'Impersonation',
  'lookalike-domain': 'Lookalike domain',
  'credential-request': 'Asks for a login',
  phishing: 'Phishing',
  'data-exfiltration': 'Data sent outside',
  'insider-threat': 'Insider threat',
  'mnpi-risk': 'Inside information',
  'evidence-destruction': 'Asks to delete evidence',
  'threat-language': 'Threat',
  harassment: 'Harassment',
  'whistleblower-report': 'Misconduct report',
  'prompt-injection': 'Tries to instruct the AI',
};

/** Reads as a sentence: "Northgate Suppliers" + "asks for payment from" + "accounts-payable". */
export const RELATION_PHRASE: Record<RelationType, string> = {
  emailed: 'emailed',
  employed_by: 'works for',
  part_of: 'is part of',
  claims_to_be: 'claims to be',
  impersonates: 'imitates',
  requests_transfer_to: 'asks for money to be sent to',
  requests_payment_from: 'asks for payment from',
  requests_credentials_from: 'asks for a login from',
  involves_amount: 'is tied to',
  owns_account: 'uses',
  held_at: 'is held at the bank with',
  replaces_account: 'replaces',
  discloses_to: 'shares internal information with',
  threatens: 'threatens',
  alleges_misconduct_by: 'accuses',
  in_deal_with: 'has a deal with',
  references: 'mentions',
  located_in: 'is in',
  same_person_as: 'may be the same person as',
  related_to: 'is connected to',
};

/** "stated" shows nothing: it is the normal case. */
export const ASSERTION_NOTE: Record<Assertion, string | null> = { stated: null, alleged: 'claimed in the email', inferred: 'our reading' };

export const ENTITY_GROUP: Record<EntityType, string> = {
  person: 'People', organization: 'Organizations', amount: 'Amounts', account: 'Accounts', location: 'Locations', reference: 'Documents',
};
