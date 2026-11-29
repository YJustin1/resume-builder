// Arm S of the baseline comparison (SPEC §7.5): the starting-point workflow.
// Three hand-maintained JSON Resume files, one per resume; the correction is
// made in one file, as a user of that workflow would; every file is rendered
// with the real `resumed export` CLI and the Even theme, as at `start`.
//
// Imports only node built-ins, pdfjs-dist (through ./pdf-text.mjs), the
// fixture files and helpers inside baseline/. Never imports src/, so it runs
// unchanged in a checkout of the `start` tag. Run: node baseline/arm-s.mjs

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, emit, ENGINEERING, occurrences, wordings } from './count.mjs';
import { pdfText } from './pdf-text.mjs';

const FILES = { 'r-security': 'security.json', 'r-cloud': 'cloud.json', 'r-engineering': 'engineering.json' };
const RESUMED = fileURLToPath(new URL('../node_modules/.bin/resumed', import.meta.url));

const { oracle, oldText, newText } = wordings();
const dir = mkdtempSync(join(tmpdir(), 'rb-arm-s-'));
try {
  // 1. The three `before` documents, written as independent files.
  for (const [id, file] of Object.entries(FILES)) writeFileSync(join(dir, file), JSON.stringify(oracle.before[id], null, 2));

  // 2. Edits needed: every file whose highlights hold the old wording must be edited separately.
  const highlights = (doc) => [...(doc.work ?? []), ...(doc.projects ?? [])].flatMap((x) => x.highlights ?? []);
  const holding = Object.keys(FILES).filter((id) => highlights(oracle.before[id]).includes(oldText));

  // 3. One edit, in security.json only.
  const securityPath = join(dir, FILES['r-security']);
  const security = JSON.parse(readFileSync(securityPath, 'utf8'));
  let replaced = 0;
  for (const item of [...(security.work ?? []), ...(security.projects ?? [])]) {
    item.highlights = (item.highlights ?? []).map((h) => (h === oldText ? (replaced++, newText) : h));
  }
  if (replaced !== 1) throw new Error(`expected to replace the old wording once in security.json, replaced ${replaced}`);
  writeFileSync(securityPath, JSON.stringify(security, null, 2));

  // 4. Render all three with `resumed export` and extract the PDF text (§7.3).
  const texts = {};
  for (const [id, file] of Object.entries(FILES)) {
    const pdf = join(dir, file.replace('.json', '.pdf'));
    const run = spawnSync(RESUMED, ['export', join(dir, file), '--theme', 'jsonresume-theme-even', '-o', pdf], { encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`resumed export ${file} failed (${run.status}): ${run.stderr || run.stdout}`);
    texts[id] = (await pdfText(readFileSync(pdf))).text;
  }

  // 5. Stale resumes, by the shared counting rule.
  const result = { arm: 'S', editsNeeded: holding.length, ...classify(texts, oldText, newText) };
  console.log('Arm S (starting point: independent JSON files, resumed 7.1.0 + jsonresume-theme-even 0.27.0)');
  console.log(`  files holding the old wording: ${holding.map((id) => FILES[id]).join(', ')}`);
  console.log(`  one edit made in: ${FILES['r-security']}`);
  for (const [id, s] of Object.entries(result.status)) console.log(`  ${FILES[id].padEnd(16)} old ×${s.old}, new ×${s.new} -> ${s.corrected ? 'corrected' : 'stale'}`);
  console.log(`  ${FILES[ENGINEERING].padEnd(16)} control ×${occurrences(texts[ENGINEERING], 'Built a request analysis workflow for service telemetry.')} -> ${result.engineeringUnchanged ? 'unchanged' : 'CHANGED'}`);
  emit(result);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
