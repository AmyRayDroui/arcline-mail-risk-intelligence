import { ExtractionDraft, RiskDraft, type Analysis, type Email, type Extraction, type StageRun } from '@mri/shared';
import type { z } from 'zod';
import type { LlmClient } from '../llm/client.ts';
import { LlmError } from '../llm/client.ts';
import { callStructured, StructuredCallError, type StructuredOptions } from '../llm/structured.ts';
import { rulesAssess } from '../rules/assess.ts';
import { cuesIn } from '../rules/cues.ts';
import { rulesExtract } from '../rules/extract.ts';
import { computeSignals } from '../signals/signals.ts';
import { finalizeAssessment, finalizeExtraction } from './finalize.ts';
import { extractionPrompt, riskPrompt } from './prompts.ts';

export interface PipelineDeps {
  llm: LlmClient | null;
  /** Shown as the fallback reason when llm is null. */
  llmNote?: string | null;
  trustedDomains: string[];
  companyName: string;
  options?: StructuredOptions;
  now?: () => Date;
}

/**
 * After the provider says the quota is gone or the key is wrong, stop calling
 * it for a while so a queue of emails does not wait on a dead service.
 */
let pausedUntil = 0;
let pauseReason = '';
export const resetLlmPause = () => { pausedUntil = 0; pauseReason = ''; };
export const llmPause = (now = Date.now()) => (now < pausedUntil ? { until: pausedUntil, reason: pauseReason } : null);

/** One agent: try the model, fall back to the rules, record what happened. Never throws for model trouble. */
const runStage = async <S extends z.ZodType>(
  stage: StageRun['stage'], deps: PipelineDeps, schema: S,
  prompt: { system: string; user: string }, fallback: () => z.infer<S>,
): Promise<{ draft: z.infer<S>; run: StageRun }> => {
  const started = Date.now();
  const run = (r: Partial<StageRun>): StageRun => ({
    stage, engine: 'llm', model: deps.llm?.model ?? null, attempts: 0,
    fallbackReason: null, warnings: [], ...r, durationMs: Date.now() - started,
  });
  const viaRules = (reason: string, attempts = 0) => ({ draft: fallback(), run: run({ engine: 'rules', model: null, attempts, fallbackReason: reason }) });

  if (!deps.llm) return viaRules(deps.llmNote ?? 'AI is turned off');
  const pause = llmPause();
  if (pause) return viaRules(pause.reason);
  try {
    const { data, attempts, warnings } = await callStructured(deps.llm, { ...prompt, schemaName: stage, schema }, deps.options);
    return { draft: data, run: run({ attempts, warnings }) };
  } catch (e) {
    const cause = e instanceof StructuredCallError ? e.cause : e;
    if (cause instanceof LlmError && (cause.reason === 'auth' || cause.reason === 'rate_limited')) {
      pausedUntil = Date.now() + Math.min(cause.retryAfterMs ?? 60_000, 15 * 60_000);
      pauseReason = cause.message;
    }
    return viaRules(e instanceof Error ? e.message : 'Model call failed', e instanceof StructuredCallError ? e.attempts : 1);
  }
};

/** Email → Agent A → Extraction → Agent B → Assessment. Agent B never sees the email. */
export const analyzeEmail = async (email: Email, deps: PipelineDeps): Promise<Analysis> => {
  const signals = computeSignals(email, deps.trustedDomains);

  const promptA = extractionPrompt(email);
  const a = await runStage('extraction', deps, ExtractionDraft, promptA, () => rulesExtract(email));
  const { extraction, warnings: warnA } = finalizeExtraction(a.draft, email, signals);
  a.run.warnings.push(...warnA, ...(promptA.truncated ? ['The email was too long; only the first part was analyzed'] : []));

  const injectionText = [email.subject ?? '', email.body, ...email.attachments.map((a) => a.extractedText)].join('\n');
  const b = await assess(extraction, deps, cuesIn(injectionText).has('injection'));
  return {
    emailId: email.id, extraction, assessment: b.assessment, stages: [a.run, b.run],
    completedAt: (deps.now?.() ?? new Date()).toISOString(),
  };
};

const assess = async (extraction: Extraction, deps: PipelineDeps, injected: boolean) => {
  const { draft, run } = await runStage('risk', deps, RiskDraft, riskPrompt(extraction), () => rulesAssess(extraction, deps.companyName));
  const { assessment, warnings } = finalizeAssessment(draft, extraction, deps.companyName, injected);
  run.warnings.push(...warnings);
  return { assessment, run };
};
