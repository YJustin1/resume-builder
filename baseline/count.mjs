// The §7.5 counting rule, shared by both arms.
//   T = the resumes that used v11 (Security, Cloud).
//   A resume in T is corrected when its PDF contains the new wording exactly
//   once and the old wording zero times; otherwise it is stale (a missing
//   bullet is stale, not corrected). Engineering is unchanged when its PDF
//   contains its own control bullet exactly once and neither v11 wording.

import { readFileSync } from 'node:fs';

const FIXTURES = new URL('../fixtures/', import.meta.url);
export const readFixture = (name) => JSON.parse(readFileSync(new URL(name, FIXTURES), 'utf8'));

export const T = ['r-security', 'r-cloud'];
export const ENGINEERING = 'r-engineering';
export const ENGINEERING_CONTROL = 'Built a request analysis workflow for service telemetry.';

/** The edit under test: v11's old text (from the input fixture) and its replacement (from the oracle). */
export function wordings() {
  const oracle = readFixture('shared-edit.expected.json');
  const input = readFixture('shared-edit.input.json');
  const v11 = input.variants.find((v) => v.id === oracle.edit.id);
  if (!v11) throw new Error(`variant ${oracle.edit.id} not found in shared-edit.input.json`);
  return { oracle, oldText: v11.text, newText: oracle.edit.text };
}

export const occurrences = (haystack, needle) => haystack.split(needle).length - 1;

/** texts: { [resumeId]: normalized PDF text } -> per-resume status and the stale count. */
export function classify(texts, oldText, newText) {
  const status = {};
  for (const id of T) {
    const o = occurrences(texts[id], oldText);
    const n = occurrences(texts[id], newText);
    status[id] = { old: o, new: n, corrected: n === 1 && o === 0 };
  }
  const e = texts[ENGINEERING];
  const engineeringUnchanged = occurrences(e, ENGINEERING_CONTROL) === 1 && occurrences(e, oldText) === 0 && occurrences(e, newText) === 0;
  return { status, stale: T.filter((id) => !status[id].corrected).length, engineeringUnchanged };
}

/** One machine-readable line for compare.mjs; everything else an arm prints is for people. */
export const emit = (result) => console.log(`RESULT ${JSON.stringify(result)}`);
