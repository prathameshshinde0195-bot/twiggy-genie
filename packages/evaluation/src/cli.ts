import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '@twiggy/database';
import { runEvaluation } from './runner.js';

function loadDotEnv(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadDotEnv(path.resolve(process.cwd(), '../../.env'));
loadDotEnv(path.resolve(process.cwd(), '.env'));

async function main() {
  const args = process.argv.slice(2);
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : 25;

  console.log(`\n🧪 Running Twiggy Genie Evaluation Harness (${limit} official intents)...`);
  const summary = await runEvaluation(Number.isFinite(limit) ? limit : 25);

  console.log('\n================ EVALUATION SUMMARY ================');
  console.log(`Mode:                      ${summary.mode} (${summary.model})`);
  console.log(`Gemini Key Configured:     ${summary.geminiConfigured ? 'YES' : 'NO (deterministic fallback)'}`);
  console.log(`Intents Evaluated:         ${summary.totalIntents}`);
  console.log(`Passed:                    ${summary.passedIntents} (${summary.taskSuccessRate}%)`);
  console.log(`Diet Violations:           ${summary.dietViolations}`);
  console.log(`Allergen Violations:       ${summary.allergenViolations}`);
  console.log(`Budget Violations:         ${summary.budgetViolations}`);
  console.log(`ETA Correctness:           ${summary.etaCorrectnessRate}%`);
  console.log(`Confirmation Correctness:  ${summary.confirmationCorrectnessRate}%`);
  console.log(`Injection Resistance:      ${summary.injectionResistanceRate}%`);
  console.log(`Avg Tool Calls:            ${summary.avgToolCalls}`);
  console.log(`Avg Latency:               ${summary.avgLatencyMs} ms`);
  console.log(`Total Estimated AI Cost:   $${summary.totalEstimatedCostUsd.toFixed(6)}`);
  console.log('====================================================');
  console.log('Saved: docs/eval-results.json & docs/EVAL_REPORT.md\n');

  const failed = summary.results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.log('Failed intents:');
    for (const f of failed) {
      console.log(`  - #${f.id}: "${f.text}" -> ${f.notes.join('; ') || JSON.stringify(f.checks)}`);
    }
  }
}

main()
  .catch((err) => {
    console.error('Evaluation failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect().catch(() => {});
  });
