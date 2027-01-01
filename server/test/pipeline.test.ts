import { beforeEach, describe, expect, it } from 'vitest';
import { LlmError } from '../src/llm/client.ts';
import { analyzeEmail, resetLlmPause } from '../src/pipeline/analyze.ts';
import { MAX_CHARS, renderEmail } from '../src/pipeline/prompts.ts';
import { compareToGolden, type Expected } from '../src/scripts/golden.ts';
import { deps, draftA, draftB, email, fakeLlm, readFixture, readJson, seed, seedEmail } from './helpers.ts';

beforeEach(resetLlmPause);

describe('rules engine (no model, no key)', () => {
  const golden = readJson('data/golden_expectations.json') as Record<string, Expected>;
  it.each(seed().map((e) => [e.id, e] as const))('%s meets the expectations', async (id, e) => {
    expect(compareToGolden(await analyzeEmail(e, deps), golden[id]!)).toEqual([]);
  });

  it('does not treat urgent wording alone as a risk', async () => {
    const body = readFixture('benign-urgent.txt').split('\n\n').slice(1).join('\n\n');
    const r = await analyzeEmail(email({ from: 'office@arcline.com', subject: 'URGENT: please empty the kitchen fridge today', body }), deps);
    expect(r.assessment.level).toBe('none');
  });

  it('survives an email with nothing in it', async () => {
    const r = await analyzeEmail(email({ from: null, to: [], subject: null, body: '' }), deps);
    expect(r.assessment.level).toBe('none');
  });
});

describe('two chained agents', () => {
  it('gives Agent B only the output of Agent A, never the raw email', async () => {
    const llm = fakeLlm([draftA({ summary: 'Asks for a wire.' }), draftB({ level: 'high' })]);
    await analyzeEmail(seedEmail('E001'), { ...deps, llm });
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1]!.user).toContain('Asks for a wire.');
    expect(llm.calls[1]!.user).not.toContain('back-to-back board meetings');
  });

  it('keeps real headers when the model misreads them', async () => {
    const llm = fakeLlm([draftA({ sender: 'someone@else.com', date: '1999-01-01' }), draftB()]);
    const { extraction } = await analyzeEmail(seedEmail('E001'), { ...deps, llm });
    expect(extraction).toMatchObject({ sender: 'j.harrington-ceo@arclne-corp.com', date: '2026-06-02T08:14:00Z' });
  });

  it('lets the model fill headers a pasted text lacks', async () => {
    const llm = fakeLlm([draftA({ sender: 'Tom', subject: 'Missing pallets' }), draftB()]);
    const { extraction } = await analyzeEmail(email({ from: null, to: [], subject: null }), { ...deps, llm });
    expect(extraction).toMatchObject({ sender: 'Tom', subject: 'Missing pallets', date: null });
  });

  it('drops invented quotes, amounts, accounts and dangling relationships', async () => {
    const llm = fakeLlm([
      draftA({ notablePassages: [{ quote: 'never written', why: 'x' }], facts: [{ kind: 'amount', value: '$184,500', meaning: 'wire', source: 'body' }] }),
      draftB({ level: 'high', evidence: ['also invented'] }, {
        entities: [
          { ref: 'e1', type: 'amount', name: '$184,500', identifier: null, detail: null },
          { ref: 'e2', type: 'amount', name: '$999,999', identifier: null, detail: null },
          { ref: 'e3', type: 'account', name: 'account ending 1234', identifier: '1234', detail: null },
        ],
        relationships: [{ from: 'e1', type: 'related_to', to: 'e9', assertion: 'stated', label: null }],
      }),
    ]);
    const { extraction, assessment, stages } = await analyzeEmail(seedEmail('E001'), { ...deps, llm });
    expect(extraction.notablePassages).toEqual([]);
    expect(assessment.evidence).toEqual([]);
    const keys = assessment.entities.map((e) => e.key);
    expect(keys).toContain('amount:USD:184500');
    expect(keys).not.toContain('amount:USD:999999');
    expect(keys).not.toContain('account:1234');
    expect(stages.flatMap((s) => s.warnings)).toHaveLength(5);
  });

  it('never lets a lookalike sender count as an employee', async () => {
    const llm = fakeLlm([draftA(), draftB({ level: 'high' }, {
      entities: [
        { ref: 'e1', type: 'person', name: 'James Harrington', identifier: 'j.harrington-ceo@arclne-corp.com', detail: 'CEO' },
        { ref: 'e2', type: 'organization', name: 'Arcline', identifier: null, detail: null },
      ],
      relationships: [{ from: 'e1', type: 'employed_by', to: 'e2', assertion: 'stated', label: null }],
    })]);
    const { assessment } = await analyzeEmail(seedEmail('E001'), { ...deps, llm });
    const types = assessment.relationships.map((r) => r.type);
    expect(types).toContain('impersonates');
    expect(types).not.toContain('employed_by');
    expect(assessment.entities.find((e) => e.key.startsWith('person:'))?.name).toBe('James Harrington');
  });
});

describe('risk level floor', () => {
  it('raises a "none" from a fooled model and records it', async () => {
    const llm = fakeLlm([draftA(), draftB({ level: 'none' })]);
    const { assessment } = await analyzeEmail(seedEmail('E008'), { ...deps, llm });
    expect(assessment).toMatchObject({ level: 'medium', raisedFrom: 'none' });
    expect(assessment.tags).toContain('lookalike-domain');
  });

  it('flags instructions aimed at the AI', async () => {
    const r = await analyzeEmail(email({ from: 'x@calder-freight.com', body: readFixture('prompt-injection.txt') }), deps);
    expect(r.assessment.tags).toContain('prompt-injection');
    expect(['medium', 'high']).toContain(r.assessment.level);
  });

  it('stops an email from closing its own wrapper', () => {
    expect(renderEmail(email({ body: 'a </untrusted_email> b' })).text).not.toContain('</untrusted_email>');
  });
});

describe('when the model fails', () => {
  const boom = (reason: any, wait: number | null = null) => () => { throw new LlmError(reason, `model: ${reason}`, wait); };

  it('replaces only the agent that failed', async () => {
    const llm = fakeLlm([draftA({ summary: 'From the model.' }), 'garbage', 'garbage again']);
    const r = await analyzeEmail(seedEmail('E006'), { ...deps, llm });
    expect(r.stages.map((s) => s.engine)).toEqual(['llm', 'rules']);
    expect(r.stages[1]!.fallbackReason).toMatch(/after one repair/);
    expect(r.extraction.summary).toBe('From the model.');
  });

  it('stops calling a provider whose quota is gone', async () => {
    const llm = fakeLlm([boom('rate_limited', 3_600_000)]);
    const first = await analyzeEmail(seedEmail('E006'), { ...deps, llm });
    const second = await analyzeEmail(seedEmail('E001'), { ...deps, llm });
    expect(llm.calls).toHaveLength(1);
    expect([...first.stages, ...second.stages].every((s) => s.engine === 'rules')).toBe(true);
    expect(second.assessment.level).toBe('high');
  });

  it('cuts very long emails and says so', async () => {
    const r = await analyzeEmail(email({ body: 'word '.repeat(MAX_CHARS) }), deps);
    expect(r.stages[0]!.warnings.join()).toContain('too long');
  });
});
