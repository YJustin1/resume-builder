// `npm run check:baseline` (SPEC §7.5): run Arm S, then Arm A, print the
// measured table and assert the expected values for the completed app:
//   Arm S = (edits needed 2, stale 1, Engineering unchanged true), Security
//           corrected, Cloud's PDF holding the old wording exactly once and the
//           new wording zero times (the independent copy kept its old text);
//   Arm A = (1, 0, true), Security and Cloud corrected, JSON exports
//           deep-equal shared-edit.expected.json `after`.
// Exit 0: both arms ran and every assertion held. Exit 1: an arm failed or an
// assertion did not hold. Exit 3: Arm S held and Arm A was UNAVAILABLE (no
// src/), the expected outcome in a checkout of `start` (run-at-start.sh).

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const UNAVAILABLE_EXIT = 3;

function run(script) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], { encoding: 'utf8' });
  process.stdout.write(r.stdout);
  if (r.stderr.trim()) process.stderr.write(r.stderr);
  const line = r.stdout.split('\n').find((l) => l.startsWith('RESULT '));
  return { status: r.status, result: line ? JSON.parse(line.slice('RESULT '.length)) : null };
}

const problems = [];
const expect = (label, actual, expected) => {
  if (actual !== expected) problems.push(`${label}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
};

const s = run('./arm-s.mjs');
if (s.status !== 0 || !s.result) problems.push(`Arm S did not complete (exit ${s.status})`);
else {
  expect('Arm S edits needed', s.result.editsNeeded, 2);
  expect('Arm S stale resumes', s.result.stale, 1);
  expect('Arm S Engineering unchanged', s.result.engineeringUnchanged, true);
  expect('Arm S Security corrected', s.result.status['r-security'].corrected, true);
  expect('Arm S Cloud old wording count', s.result.status['r-cloud'].old, 1);
  expect('Arm S Cloud new wording count', s.result.status['r-cloud'].new, 0);
}

console.log('');
const a = run('./arm-a.mjs');
const unavailable = a.status === UNAVAILABLE_EXIT && !a.result;
if (!unavailable) {
  if (a.status !== 0 || !a.result) problems.push(`Arm A did not complete (exit ${a.status})`);
  else {
    expect('Arm A edits needed', a.result.editsNeeded, 1);
    expect('Arm A stale resumes', a.result.stale, 0);
    expect('Arm A Engineering unchanged', a.result.engineeringUnchanged, true);
    expect('Arm A Security corrected', a.result.status['r-security'].corrected, true);
    expect('Arm A Cloud corrected', a.result.status['r-cloud'].corrected, true);
    expect('Arm A exports deep-equal after', a.result.exportsMatchAfter, true);
  }
}

const cell = (r, k) => (r ? String(r[k]) : '—');
console.log('\nBaseline comparison (SPEC §7.5, T21 data: one shared wording v11 used by Security and Cloud)');
console.log('                         edits needed   stale resumes   Engineering unchanged');
console.log(`Arm S (starting point)   ${cell(s.result, 'editsNeeded').padEnd(15)}${cell(s.result, 'stale').padEnd(16)}${cell(s.result, 'engineeringUnchanged')}`);
console.log(`Arm A (this application) ${unavailable ? 'UNAVAILABLE (application code not present)' : `${cell(a.result, 'editsNeeded').padEnd(15)}${cell(a.result, 'stale').padEnd(16)}${cell(a.result, 'engineeringUnchanged')}`}`);
console.log('Expected: Arm S = (2, 1, true); Arm A = (1, 0, true)');

if (problems.length > 0) {
  console.log(`\nFAIL\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (unavailable) {
  console.log('\nArm S as expected; Arm A unavailable (no src/).');
  process.exit(UNAVAILABLE_EXIT);
}
console.log('\nPASS: every assertion held.');
