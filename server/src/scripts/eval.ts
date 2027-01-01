/**
 * Compares the pipeline with data/golden_expectations.json.
 *   npm run eval -- --rules            rules only, no network
 *   npm run eval                       the model from .env, about 2 calls per email
 *   npm run eval -- --only E001,E004   a few emails, to save free quota
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { llmFromEnv } from '../llm/config.ts';
import { analyzeEmail } from '../pipeline/analyze.ts';
import { parseSeed } from '../pipeline/seed.ts';
import { compareToGolden, type Expected } from './golden.ts';

const args = process.argv.slice(2);
const read = (f: string) => JSON.parse(readFileSync(new URL(`../../../data/${f}`, import.meta.url), 'utf8'));
const golden = read('golden_expectations.json') as Record<string, Expected>;
const only = args.includes('--only') ? args[args.indexOf('--only') + 1]?.split(',') : null;
const setup = args.includes('--rules') ? { client: null, provider: 'none', gapMs: 0, note: 'Rules only' } : llmFromEnv(process.env);
console.log(setup.client ? `Model: ${setup.client.provider} ${setup.client.model}` : `No model: ${setup.note}`);

const emails = parseSeed(read('mock_mailbox_data.json')).filter((e) => !only || only.includes(e.id));
const results = [];
let failed = 0;
for (const [i, email] of emails.entries()) {
  if (setup.client && i > 0) await new Promise((r) => setTimeout(r, setup.gapMs));
  const analysis = await analyzeEmail(email, {
    llm: setup.client, llmNote: setup.note,
    trustedDomains: (process.env.TRUSTED_DOMAINS || 'arcline.com').split(',').map((s) => s.trim()),
    companyName: process.env.COMPANY_NAME || 'Arcline',
  });
  const problems = compareToGolden(analysis, golden[email.id]!);
  if (problems.length) failed++;
  results.push(analysis);
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${email.id} ${analysis.assessment.level.padEnd(6)} ${analysis.stages.map((s) => s.engine).join('+')}  ${email.subject}`);
  for (const p of problems) console.log(`       ${p}`);
  for (const s of analysis.stages) {
    if (setup.client && s.fallbackReason) console.log(`       ${s.stage} fell back: ${s.fallbackReason}`);
    for (const w of s.warnings) console.log(`       note: ${w}`);
  }
}
writeFileSync(new URL('../../../data/eval-latest.json', import.meta.url), JSON.stringify(results, null, 2));
console.log(`\n${emails.length - failed} of ${emails.length} emails meet the expectations. Full output: data/eval-latest.json`);
process.exitCode = failed ? 1 : 0;
