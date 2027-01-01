import { z } from 'zod';
import { LlmError, type LlmClient } from './client.ts';

/** JSON Schema that strict mode accepts: no $schema key, nothing optional. */
export const wireSchema = (schema: z.ZodType): Record<string, unknown> => {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema, { target: 'draft-7', reused: 'inline' }) as Record<string, unknown>;
  return rest;
};

/** Pulls the JSON object out of a reply that may carry fences or chatter. */
export const parseJson = (text: string): unknown => {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON object in the reply');
  return JSON.parse(clean.slice(start, end + 1));
};

/**
 * Drops invalid items from arrays instead of rejecting the whole reply: one
 * made-up tag should not cost us a correct assessment. Missing or wrong
 * required values still fail.
 */
export const salvage = (schema: z.ZodType, value: unknown, path = ''): { value: unknown; dropped: string[] } => {
  const dropped: string[] = [];
  if (schema instanceof z.ZodObject && value && typeof value === 'object' && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(schema.shape as Record<string, z.ZodType>)) {
      let v = (value as Record<string, unknown>)[key];
      if (v === undefined && child instanceof z.ZodNullable) v = null;
      if (v == null && child instanceof z.ZodArray) v = [];
      const r = salvage(child, v, path ? `${path}.${key}` : key);
      out[key] = r.value;
      dropped.push(...r.dropped);
    }
    return { value: out, dropped };
  }
  if (schema instanceof z.ZodArray && Array.isArray(value)) {
    const element = schema.element as z.ZodType;
    const kept: unknown[] = [];
    value.forEach((item, i) => {
      const r = salvage(element, item, `${path}[${i}]`);
      if (element.safeParse(r.value).success) { kept.push(r.value); dropped.push(...r.dropped); }
      else dropped.push(`Dropped invalid ${path}[${i}]`);
    });
    return { value: kept, dropped };
  }
  return { value, dropped };
};

export interface StructuredOptions {
  /** Retries after a transport failure (429, 5xx, timeout, network). */
  maxRetries?: number;
  /** A longer wait than this means "daily quota gone": give up, use the rules. */
  maxWaitMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface StructuredResult<T> { data: T; attempts: number; warnings: string[] }

export class StructuredCallError extends Error {
  constructor(message: string, readonly attempts: number, readonly cause: unknown) {
    super(message);
    this.name = 'StructuredCallError';
  }
}

const RETRYABLE = new Set(['timeout', 'network', 'rate_limited', 'server_error', 'empty_reply']);

/** Call → parse → validate → one repair round → give up with a clear reason. */
export const callStructured = async <S extends z.ZodType>(
  client: LlmClient,
  input: { system: string; user: string; schemaName: string; schema: S },
  { maxRetries = 2, maxWaitMs = 65_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }: StructuredOptions = {},
): Promise<StructuredResult<z.infer<S>>> => {
  const schema = wireSchema(input.schema);
  let attempts = 0;
  let retries = 0;
  let repaired = false;
  let user = input.user;

  for (;;) {
    attempts++;
    let reply: string;
    try {
      reply = await client.complete({ system: input.system, user, schemaName: input.schemaName, schema });
    } catch (e) {
      const retryable = e instanceof LlmError && RETRYABLE.has(e.reason);
      const wait = (e instanceof LlmError ? e.retryAfterMs : null) ?? 1000 * 2 ** retries;
      if (!retryable || retries >= maxRetries || wait > maxWaitMs) {
        throw new StructuredCallError(e instanceof Error ? e.message : 'Model call failed', attempts, e);
      }
      // A slow model is rarely faster the second time: a timeout uses up two retries.
      retries += e.reason === 'timeout' ? 2 : 1;
      await sleep(wait);
      continue;
    }

    let problem: string;
    try {
      const { value, dropped } = salvage(input.schema, parseJson(reply));
      const parsed = input.schema.safeParse(value);
      if (parsed.success) return { data: parsed.data, attempts, warnings: dropped };
      problem = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
    } catch (e) {
      problem = e instanceof Error ? e.message : 'Unreadable reply';
    }
    if (repaired) throw new StructuredCallError(`Reply was not valid after one repair: ${problem}`, attempts, null);
    repaired = true;
    user = `${input.user}\n\nYour previous reply could not be used. Problems: ${problem}\nReply again with only the corrected JSON object.`;
  }
};
