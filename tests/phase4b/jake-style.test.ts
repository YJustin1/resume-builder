// fixtures/jake-style.input.json is fictional demo data (SPEC §9, `demo:seed
// -- --jake-style`), not an oracle: no expected text is checked. This keeps the
// sample usable: it loads, every resume exports as a valid JSON Resume
// document, prints on exactly one page, and keeps the D18 bullet order.

import { describe, expect, it } from 'vitest';
import { validateResumeDocument } from '../../src/core/fields.ts';
import { freshLibrary, readFixture } from '../support/harness.ts';
import { Api } from '../support/http.ts';
import { printedBulletProblems } from '../support/pdf.ts';

const INPUT = readFixture('jake-style.input.json');
const RESUMES: string[] = INPUT.resumes.map((r: { id: string }) => r.id);

describe('jake-style demo data', () => {
  it('has distinct wordings: every accomplishment has at least one variant, and no variant text repeats', () => {
    const texts: string[] = INPUT.variants.map((v: { text: string }) => v.text);
    expect(new Set(texts).size).toBe(texts.length);
    for (const a of INPUT.accomplishments) {
      expect(INPUT.variants.some((v: { accomplishmentId: string }) => v.accomplishmentId === a.id), a.id).toBe(true);
    }
  });

  it.each(RESUMES)(
    '%s: valid JSON Resume, one printed page, no overflow warning, D18 bullet order',
    async (id) => {
      const api = new Api(freshLibrary('jake-style.input.json'));
      const json = await api.call('GET', `/api/resumes/${id}/export/json`);
      expect(json.status).toBe(200);
      expect(validateResumeDocument(json.body)).toEqual([]);
      const { pdf, headers, printedHtml } = await api.printed(id);
      expect(pdf.pageCount).toBe(1);
      expect(headers.get('x-overflow-warning')).toBe('false');
      expect(printedBulletProblems(printedHtml, json.body)).toEqual([]);
    },
    60_000,
  );
});
