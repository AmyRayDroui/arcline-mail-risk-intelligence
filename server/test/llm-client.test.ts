import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createLlmClient } from '../src/llm/client.ts';
import { llmFromEnv } from '../src/llm/config.ts';

let close = () => {};
afterEach(() => close());

/** A real local HTTP server standing in for the provider. */
const provider = async (handle: (body: any, res: ServerResponse, req: IncomingMessage) => void) => {
  const bodies: any[] = [];
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => { const b = JSON.parse(raw); bodies.push(b); handle(b, res, req); });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  close = () => { server.closeAllConnections(); server.close(); };
  const client = createLlmClient({
    provider: 'test', model: 'm', apiKey: 'k', timeoutMs: 200, extra: { reasoning_effort: 'low' },
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`,
  });
  return { client, bodies };
};
const ok = (res: ServerResponse, content: string | null = '{}') => res.end(JSON.stringify({ choices: [{ message: { content } }] }));
const ask = { system: 's', user: 'u', schemaName: 'n', schema: { type: 'object' } };

describe('LLM client', () => {
  it('sends a strict schema request with the key', async () => {
    let auth: string | undefined;
    const { client, bodies } = await provider((_b, res, req) => { auth = `${req.url} ${req.headers.authorization}`; ok(res); });
    expect(await client.complete(ask)).toBe('{}');
    expect(auth).toBe('/v1/chat/completions Bearer k');
    expect(bodies[0]).toMatchObject({ temperature: 0, reasoning_effort: 'low', response_format: { type: 'json_schema', json_schema: { strict: true } } });
  });

  it('steps down to plain JSON mode after a 400 and stays there', async () => {
    const { client, bodies } = await provider((b, res) => { if (b.response_format.type === 'json_schema') { res.statusCode = 400; res.end('no schema support'); } else ok(res); });
    await client.complete(ask);
    await client.complete(ask);
    expect(bodies.map((b) => b.response_format.type)).toEqual(['json_schema', 'json_object', 'json_object']);
    expect(bodies[1].messages[0].content).toContain('JSON Schema');
  });

  it('drops provider extras when they are the problem', async () => {
    const { client, bodies } = await provider((b, res) => { if (b.reasoning_effort) { res.statusCode = 400; res.end('unknown field'); } else ok(res); });
    await client.complete(ask);
    expect(bodies).toHaveLength(3);
  });

  it.each([[429, 'rate_limited'], [401, 'auth'], [503, 'server_error']])('maps %i to %s', async (status, reason) => {
    const { client } = await provider((_b, res) => { res.statusCode = status; res.setHeader('retry-after', '5'); res.end(); });
    await expect(client.complete(ask)).rejects.toMatchObject({ reason, ...(status === 429 ? { retryAfterMs: 5000 } : {}) });
  });

  it('times out, and reports empty replies', async () => {
    const slow = await provider(() => {});
    await expect(slow.client.complete(ask)).rejects.toMatchObject({ reason: 'timeout' });
    close();
    const empty = await provider((_b, res) => ok(res, null));
    await expect(empty.client.complete(ask)).rejects.toMatchObject({ reason: 'empty_reply' });
  });
});

describe('llmFromEnv', () => {
  it('runs without a key', () => {
    expect(llmFromEnv({})).toMatchObject({ client: null, note: expect.stringContaining('GROQ_API_KEY') });
    expect(llmFromEnv({ LLM_PROVIDER: 'none' }).client).toBeNull();
    expect(llmFromEnv({ LLM_PROVIDER: 'typo' }).note).toContain('typo');
  });
  it('needs no key for Ollama', () => expect(llmFromEnv({ LLM_PROVIDER: 'ollama' }).client?.provider).toBe('ollama'));
});
