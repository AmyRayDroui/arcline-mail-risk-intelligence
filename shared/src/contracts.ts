import { z } from 'zod';
import {
  ASSERTIONS, ENTITY_TYPES, RELATION_TYPES, RISK_LEVELS, RISK_TAGS, SIGNAL_CODES, keysOf,
} from './vocab.ts';

const Level = z.enum(RISK_LEVELS);
const Tag = z.enum(keysOf(RISK_TAGS));
const EntityKind = z.enum(keysOf(ENTITY_TYPES));
const RelationKind = z.enum(keysOf(RELATION_TYPES));

// ───────────────────────── 1. Input: one normalized email ─────────────────────

export const Attachment = z.object({
  filename: z.string(),
  extractedText: z.string(),
});

/** Every ingestion path (seed, paste, .txt, .eml, .pdf) ends in this shape. */
export const Email = z.object({
  id: z.string(),
  source: z.enum(['seed', 'paste', 'upload']),
  /** Null when a pasted text or PDF has no headers. Agent A may then fill it in. */
  from: z.string().nullable(),
  to: z.array(z.string()),
  /** ISO 8601, or null when unknown. Never substitute "now". */
  date: z.string().nullable(),
  subject: z.string().nullable(),
  body: z.string(),
  attachments: z.array(Attachment),
  receivedAt: z.string(),
});

// ───────────────────────── 2. What the models return (wire) ───────────────────
// Rules for these two schemas: every field required, no optional(), use
// nullable() instead, no length or format limits. Strict JSON-schema mode on
// free providers rejects anything else. server/test/schemas.test.ts checks it.

export const Fact = z.object({
  kind: z.enum(['amount', 'date', 'account', 'reference', 'link', 'other']),
  value: z.string(),
  /** What the value means, e.g. "new payment account". */
  meaning: z.string(),
  /** "body" or the attachment filename. */
  source: z.string(),
});

export const Ask = z.object({
  action: z.string(),
  deadline: z.string().nullable(),
});

export const Passage = z.object({
  /** Copied word for word from the email, so code can verify and highlight it. */
  quote: z.string(),
  why: z.string(),
});

export const ExtractionDraft = z.object({
  sender: z.string().nullable(),
  recipients: z.array(z.string()),
  date: z.string().nullable(),
  subject: z.string().nullable(),
  summary: z.string(),
  asks: z.array(Ask),
  facts: z.array(Fact),
  people: z.array(z.object({ name: z.string(), role: z.string().nullable() })),
  organizations: z.array(z.string()),
  locations: z.array(z.string()),
  notablePassages: z.array(Passage),
  attachmentSummaries: z.array(z.object({ filename: z.string(), summary: z.string() })),
});

export const EntityDraft = z.object({
  /** Local handle used by relationships in the same reply: "e1", "e2"… */
  ref: z.string(),
  type: EntityKind,
  name: z.string(),
  /** Email address for people, digits for accounts, otherwise null. */
  identifier: z.string().nullable(),
  detail: z.string().nullable(),
});

export const RelationshipDraft = z.object({
  from: z.string(),
  type: RelationKind,
  to: z.string(),
  assertion: z.enum(ASSERTIONS),
  label: z.string().nullable(),
});

export const RiskDraft = z.object({
  risk: z.object({
    level: Level,
    rationale: z.string(),
    tags: z.array(Tag),
    evidence: z.array(z.string()),
  }),
  entities: z.array(EntityDraft),
  relationships: z.array(RelationshipDraft),
});

// ───────────────────────── 3. What the pipeline stores ────────────────────────

export const Signal = z.object({ code: z.enum(SIGNAL_CODES), detail: z.string() });

/** Agent A's final output, and the ONLY input Agent B receives. */
export const Extraction = ExtractionDraft.extend({
  emailId: z.string(),
  /** Computed by code from addresses and links, not by the model. */
  signals: z.array(Signal),
});

export const Entity = z.object({
  /** Canonical key, the same across emails: "person:s.pillai@arcline.com". */
  key: z.string(),
  type: EntityKind,
  name: z.string(),
  detail: z.string().nullable(),
});

export const Relationship = z.object({
  fromKey: z.string(),
  type: RelationKind,
  toKey: z.string(),
  assertion: z.enum(ASSERTIONS),
  label: z.string().nullable(),
});

/** Agent B's final output. */
export const Assessment = z.object({
  level: Level,
  rationale: z.string(),
  tags: z.array(Tag),
  evidence: z.array(z.string()),
  /** Set when code raised the level the model gave. Code never lowers it. */
  raisedFrom: Level.nullable(),
  entities: z.array(Entity),
  relationships: z.array(Relationship),
});

export const StageRun = z.object({
  stage: z.enum(['extraction', 'risk']),
  engine: z.enum(['llm', 'rules']),
  model: z.string().nullable(),
  attempts: z.number(),
  durationMs: z.number(),
  /** Why the rules engine ran instead of the model. Null when the model worked. */
  fallbackReason: z.string().nullable(),
  /** Everything code dropped or corrected in the model's reply. */
  warnings: z.array(z.string()),
});

export const Analysis = z.object({
  emailId: z.string(),
  extraction: Extraction,
  assessment: Assessment,
  stages: z.array(StageRun),
  completedAt: z.string(),
});

export type Attachment = z.infer<typeof Attachment>;
export type Email = z.infer<typeof Email>;
export type Fact = z.infer<typeof Fact>;
export type Passage = z.infer<typeof Passage>;
export type ExtractionDraft = z.infer<typeof ExtractionDraft>;
export type EntityDraft = z.infer<typeof EntityDraft>;
export type RelationshipDraft = z.infer<typeof RelationshipDraft>;
export type RiskDraft = z.infer<typeof RiskDraft>;
export type Signal = z.infer<typeof Signal>;
export type Extraction = z.infer<typeof Extraction>;
export type Entity = z.infer<typeof Entity>;
export type Relationship = z.infer<typeof Relationship>;
export type Assessment = z.infer<typeof Assessment>;
export type StageRun = z.infer<typeof StageRun>;
export type Analysis = z.infer<typeof Analysis>;
