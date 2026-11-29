// Arm A of the baseline comparison (SPEC §7.5): this application.
// The same three resumes, as saved configurations over one shared library;
// the correction is one PATCH of the shared wording, and every PDF comes from
// the application's own export endpoint.
//
// The only "cannot do" is a checkout without application code: when src/ does
// not exist (checked on the file system before any import), it reports
// UNAVAILABLE and exits 3. With src/ present, any import or runtime error is a
// failure (exit 1). Run: node baseline/arm-a.mjs

import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { classify, emit, ENGINEERING, ENGINEERING_CONTROL, occurrences, readFixture, wordings } from './count.mjs';
import { pdfText } from './pdf-text.mjs';

export const UNAVAILABLE_EXIT = 3;
const SRC = new URL('../src/', import.meta.url);

if (!existsSync(SRC)) {
  console.log('Arm A: UNAVAILABLE (application code not present)');
  process.exit(UNAVAILABLE_EXIT);
}

const dir = mkdtempSync(join(tmpdir(), 'rb-arm-a-'));
let db;
try {
  const [{ openDatabase }, { Library }, { loadFixture }, { createApp }] = await Promise.all([
    import(new URL('db/database.ts', SRC).href),
    import(new URL('db/library.ts', SRC).href),
    import(new URL('db/seed.ts', SRC).href),
    import(new URL('server/app.ts', SRC).href),
  ]);
  const { oracle, oldText, newText } = wordings();

  // 1. Seed shared-edit.input.json into a temporary database.
  db = openDatabase(join(dir, 'arm-a.sqlite'));
  const lib = new Library(db);
  loadFixture(lib, readFixture('shared-edit.input.json'));
  const app = createApp(lib);

  // 2–3. One edit: PATCH the shared wording.
  const patch = await app.request(`/api/variants/${oracle.edit.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: newText }),
  });
  if (patch.status !== 200) throw new Error(`PATCH /api/variants/${oracle.edit.id} returned ${patch.status}: ${await patch.text()}`);

  // 4. Export every resume through the application: JSON and PDF.
  const ids = Object.keys(oracle.after);
  const texts = {};
  const mismatched = [];
  for (const id of ids) {
    const json = await app.request(`/api/resumes/${id}/export/json`);
    if (json.status !== 200) throw new Error(`export/json ${id} returned ${json.status}: ${await json.text()}`);
    // 6. The exports must deep-equal shared-edit.expected.json `after`.
    if (!isDeepStrictEqual(await json.json(), oracle.after[id])) mismatched.push(id);
    const pdf = await app.request(`/api/resumes/${id}/export/pdf`);
    if (pdf.status !== 200) throw new Error(`export/pdf ${id} returned ${pdf.status}: ${await pdf.text()}`);
    texts[id] = (await pdfText(new Uint8Array(await pdf.arrayBuffer()))).text;
  }

  // 5. Stale resumes, by the same counting rule as Arm S.
  const result = { arm: 'A', editsNeeded: 1, ...classify(texts, oldText, newText), exportsMatchAfter: mismatched.length === 0, mismatched };
  console.log('Arm A (this application: one shared library, saved configurations)');
  console.log(`  one edit: PATCH /api/variants/${oracle.edit.id}`);
  for (const [id, s] of Object.entries(result.status)) console.log(`  ${id.padEnd(16)} old ×${s.old}, new ×${s.new} -> ${s.corrected ? 'corrected' : 'stale'}`);
  console.log(`  ${ENGINEERING.padEnd(16)} control ×${occurrences(texts[ENGINEERING], ENGINEERING_CONTROL)} -> ${result.engineeringUnchanged ? 'unchanged' : 'CHANGED'}`);
  console.log(`  JSON exports deep-equal shared-edit.expected.json after: ${result.exportsMatchAfter ? 'yes' : `NO (${mismatched.join(', ')})`}`);
  emit(result);
} catch (error) {
  console.log(`Arm A: FAILED (${error instanceof Error ? error.message : String(error)})`);
  process.exitCode = 1;
} finally {
  db?.close?.();
  rmSync(dir, { recursive: true, force: true });
}
