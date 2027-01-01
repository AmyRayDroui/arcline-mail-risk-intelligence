import { createLlmClient, type LlmClient } from './client.ts';

// Checked against provider docs on 31 December 2026. Free models change often:
// if a call returns 404 or 400, look up the current ID and set LLM_MODEL.
const PRESETS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b', keyVar: 'GROQ_API_KEY',
    // 8,000 tokens a minute, roughly 4,000 per email: two emails a minute.
    gapMs: 30_000,
    extra: { reasoning_effort: 'low', max_completion_tokens: 2500 },
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', keyVar: 'GEMINI_API_KEY', gapMs: 8_000,
    extra: { reasoning_effort: 'low' },
  },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.1', keyVar: null, gapMs: 0, extra: {} },
} as const;

export interface LlmSetup {
  client: LlmClient | null;
  provider: string;
  /** Minimum time between two emails in the queue, to stay inside the free limits. */
  gapMs: number;
  /** Plain sentence for the UI when no model is available. */
  note: string | null;
}

export const llmFromEnv = (env: NodeJS.ProcessEnv): LlmSetup => {
  const provider = (env.LLM_PROVIDER || 'groq').toLowerCase();
  if (provider === 'none') return { client: null, provider, gapMs: 0, note: 'AI is turned off. Results come from the built-in rules.' };
  const preset = PRESETS[provider as keyof typeof PRESETS];
  if (!preset) return { client: null, provider, gapMs: 0, note: `Unknown LLM_PROVIDER "${provider}". Results come from the built-in rules.` };
  const apiKey = preset.keyVar ? env[preset.keyVar]?.trim() || null : null;
  if (preset.keyVar && !apiKey) return { client: null, provider, gapMs: 0, note: `${preset.keyVar} is not set. Results come from the built-in rules.` };
  return {
    provider,
    gapMs: preset.gapMs,
    note: null,
    client: createLlmClient({
      provider,
      model: env.LLM_MODEL?.trim() || preset.model,
      baseUrl: env.LLM_BASE_URL?.trim() || preset.baseUrl,
      apiKey,
      timeoutMs: Number(env.LLM_TIMEOUT_MS) || (provider === 'ollama' ? 120_000 : 30_000),
      extra: preset.extra,
    }),
  };
};
