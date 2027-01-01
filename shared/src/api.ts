import type { Analysis, Email, Entity } from './contracts.ts';
import type { Assertion, RelationType, RiskLevel, RiskTag } from './vocab.ts';

/**
 * queued      waiting for its turn
 * processing  agents are running
 * done        both agents answered through the model
 * degraded    finished, but the rules engine replaced at least one agent
 * failed      nothing could be produced; the original email is still readable
 */
export type ProcessingStatus = 'queued' | 'processing' | 'done' | 'degraded' | 'failed';

export interface EmailListItem {
  id: string;
  from: string | null;
  subject: string | null;
  date: string | null;
  receivedAt: string;
  source: Email['source'];
  hasAttachments: boolean;
  status: ProcessingStatus;
  /** Null until the email has been processed. */
  level: RiskLevel | null;
  tags: RiskTag[];
}

export interface EmailListResponse {
  emails: EmailListItem[];
  /** Drives the "Analyzing 3 of 10" notice and tells the client to keep polling. */
  progress: { total: number; pending: number };
  engine: { provider: string; model: string | null; available: boolean; note: string | null };
}

export interface EmailDetail {
  email: Email;
  status: ProcessingStatus;
  error: string | null;
  analysis: Analysis | null;
}

export interface GraphNode extends Entity {
  emailIds: string[];
  /** Highest level among the emails that mention this entity. */
  maxLevel: RiskLevel;
  degree: number;
}

export interface GraphEdge {
  id: string;
  fromKey: string;
  toKey: string;
  type: RelationType;
  /** Weakest claim wins: alleged, then inferred, then stated. */
  assertion: Assertion;
  labels: string[];
  emailIds: string[];
}

export interface GraphResponse {
  /** Our own company's node, so the client can hide it. Null if it is not in the graph. */
  companyKey: string | null;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export type ApiErrorCode =
  | 'VALIDATION' | 'NOT_FOUND' | 'UNSUPPORTED_FILE' | 'FILE_TOO_LARGE'
  | 'NO_TEXT_FOUND' | 'DUPLICATE' | 'INTERNAL';

export interface ApiError {
  error: { code: ApiErrorCode; message: string; details?: unknown };
}
