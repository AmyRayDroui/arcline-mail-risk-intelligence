import { ExtractionDraft, RiskDraft } from '@mri/shared';
import { describe, expect, it } from 'vitest';
import { wireSchema } from '../src/llm/structured.ts';

/** Groq strict mode: every property required, no extra properties, no exotic keywords. */
const check = (node: any, path: string, problems: string[]) => {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach((n, i) => check(n, `${path}[${i}]`, problems)); return; }
  if (node.type === 'object') {
    if (node.additionalProperties !== false) problems.push(`${path}: additionalProperties must be false`);
    const missing = Object.keys(node.properties ?? {}).filter((k) => !node.required?.includes(k));
    if (missing.length) problems.push(`${path}: not required: ${missing}`);
  }
  for (const k of ['minLength', 'maxLength', 'pattern', 'format', 'minimum', 'maximum', 'minItems', 'maxItems', 'default', '$schema', '$ref']) {
    if (k in node && typeof node[k] !== 'object') problems.push(`${path}: remove ${k}`);
  }
  for (const [k, v] of Object.entries(node)) check(v, `${path}.${k}`, problems);
};

describe('wire schemas work in strict JSON-schema mode', () => {
  it.each([['extraction', ExtractionDraft], ['risk', RiskDraft]] as const)('%s', (_n, schema) => {
    const problems: string[] = [];
    check(wireSchema(schema), 'root', problems);
    expect(problems).toEqual([]);
  });
});
