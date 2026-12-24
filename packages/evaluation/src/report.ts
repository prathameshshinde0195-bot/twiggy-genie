import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdownReport, type EvalSummary } from './runner.js';

function findRepoRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 5; i += 1) {
    if (fs.existsSync(path.join(dir, 'docs', 'eval-results.json'))) return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}

const root = findRepoRoot();
const jsonPath = path.join(root, 'docs', 'eval-results.json');
if (!fs.existsSync(jsonPath)) {
  console.error('No docs/eval-results.json found. Run "pnpm eval" or "pnpm eval:all" first.');
  process.exit(1);
}
const summary = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as EvalSummary;
const md = renderMarkdownReport(summary);
fs.writeFileSync(path.join(root, 'docs', 'EVAL_REPORT.md'), md);
console.log(md);
