import { RiskDraft } from '@mri/shared';
import { describe, expect, it, vi } from 'vitest';
import { LlmError } from '../src/llm/client.ts';
import { callStructured, parseJson } from '../src/llm/structured.ts';
import { draftB, fakeLlm } from './helpers.ts';

const input = { system: 's', user: 'u', schemaName: 'risk', schema: RiskDraft };
const fail = (reason: any, wait: number | null = null) => () => { throw new LlmError(reason, reason, wait); };

describe('parseJson', () => {
  it('ignores fences, chatter and thinking', () => {
    expect(parseJson('<think>{no}</think>Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it('throws on text without JSON', () => expect(() => parseJson('I cannot help')).toThrow());
});

describe('callStructured', () => {
  it('returns valid data on the first try', async () => {
    const r = await callStructured(fakeLlm([draftB()]), input);
    expect(r).toMatchObject({ attempts: 1, warnings: [] });
  });

  it('drops one bad tag instead of losing the whole reply', async () => {
    const r = await callStructured(fakeLlm([draftB({ level: 'high', tags: ['urgency', 'very-bad'] })]), input);
    expect(r.data.risk.tags).toEqual(['urgency']);
    expect(r.warnings).toHaveLength(1);
  });

  it('asks once for a repair and names the problem', async () => {
    const llm = fakeLlm(['garbage', draftB()]);
    const r = await callStructured(llm, input);
    expect(r.attempts).toBe(2);
    expect(llm.calls[1]!.user).toContain('No JSON object');
  });

  it('gives up after a failed repair', async () => {
    await expect(callStructured(fakeLlm(['x', 'y']), input)).rejects.toThrow(/after one repair/);
  });

  it('waits as long as the provider asks, then retries', async () => {
    const sleep = vi.fn(async () => {});
    const r = await callStructured(fakeLlm([fail('rate_limited', 7000), draftB()]), input, { sleep });
    expect(sleep).toHaveBeenCalledWith(7000);
    expect(r.attempts).toBe(2);
  });

  it('does not wait for a daily quota', async () => {
    const sleep = vi.fn(async () => {});
    await expect(callStructured(fakeLlm([fail('rate_limited', 3_600_000)]), input, { sleep })).rejects.toMatchObject({ attempts: 1 });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('does not retry a wrong key', async () => {
    await expect(callStructured(fakeLlm([fail('auth')]), input)).rejects.toMatchObject({ attempts: 1 });
  });

  it('retries server errors at most twice and a timeout once', async () => {
    const sleep = async () => {};
    await expect(callStructured(fakeLlm([fail('server_error'), fail('server_error'), fail('server_error')]), input, { sleep })).rejects.toMatchObject({ attempts: 3 });
    await expect(callStructured(fakeLlm([fail('timeout'), fail('timeout')]), input, { sleep })).rejects.toMatchObject({ attempts: 2 });
  });
});
