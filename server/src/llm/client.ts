/**
 * One client for every provider: Groq, Gemini and Ollama all accept the
 * OpenAI-compatible /chat/completions request, so switching is configuration.
 */
export type LlmFailure = 'timeout' | 'network' | 'rate_limited' | 'server_error' | 'bad_request' | 'auth' | 'empty_reply';

export class LlmError extends Error {
  constructor(readonly reason: LlmFailure, message: string, readonly retryAfterMs: number | null = null) {
    super(message);
    this.name = 'LlmError';
  }
}

export interface LlmRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
}

export interface LlmClient {
  readonly provider: string;
  readonly model: string;
  complete(req: LlmRequest): Promise<string>;
}

export interface LlmConfig {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string | null;
  timeoutMs: number;
  /** Extra body fields for one provider, e.g. reasoning_effort. */
  extra?: Record<string, unknown>;
}

type FetchLike = typeof fetch;

export const createLlmClient = (cfg: LlmConfig, fetchFn: FetchLike = fetch): LlmClient => {
  // Providers differ in what they accept. Each 400 moves us one step down this
  // list, and we stay on the first step that works.
  const modes = [
    { schema: true, extra: true },
    { schema: false, extra: true },
    { schema: false, extra: false },
  ] as const;
  let mode = 0;

  const call = async (req: LlmRequest, { schema: useSchema, extra }: (typeof modes)[number]): Promise<string> => {
    const system = useSchema
      ? req.system
      : `${req.system}\n\nReply with one JSON object that matches this JSON Schema:\n${JSON.stringify(req.schema)}`;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), cfg.timeoutMs);
    try {
      const res = await fetchFn(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        signal: abort.signal,
        headers: { 'content-type': 'application/json', ...(cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}) },
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0,
          messages: [{ role: 'system', content: system }, { role: 'user', content: req.user }],
          response_format: useSchema
            ? { type: 'json_schema', json_schema: { name: req.schemaName, strict: true, schema: req.schema } }
            : { type: 'json_object' },
          ...(extra ? cfg.extra : {}),
        }),
      });
      if (!res.ok) {
        const text = (await res.text().catch(() => '')).slice(0, 300);
        const wait = Number(res.headers.get('retry-after'));
        if (res.status === 429) throw new LlmError('rate_limited', 'Provider rate limit reached', Number.isFinite(wait) && wait > 0 ? wait * 1000 : null);
        if (res.status === 401 || res.status === 403) throw new LlmError('auth', 'Provider rejected the API key');
        if (res.status >= 500) throw new LlmError('server_error', `Provider returned ${res.status}`);
        throw new LlmError('bad_request', `Provider returned ${res.status}: ${text}`);
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
      const content = data.choices?.[0]?.message?.content;
      if (!content?.trim()) throw new LlmError('empty_reply', 'Provider returned an empty reply');
      return content;
    } catch (e) {
      if (e instanceof LlmError) throw e;
      if (abort.signal.aborted) throw new LlmError('timeout', `No reply within ${cfg.timeoutMs} ms`);
      throw new LlmError('network', e instanceof Error ? e.message : 'Network error');
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    provider: cfg.provider,
    model: cfg.model,
    async complete(req) {
      for (let step = mode; ; step++) {
        try {
          const reply = await call(req, modes[step]!);
          mode = step;
          return reply;
        } catch (e) {
          if (!(e instanceof LlmError) || e.reason !== 'bad_request' || step === modes.length - 1) throw e;
        }
      }
    },
  };
};
