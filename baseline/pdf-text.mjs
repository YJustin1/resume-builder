// PDF text extraction for the baseline comparison (SPEC §7.5), following §7.3:
// pdf.js with its own normalization off, runs sorted by position into visual
// lines, abutting runs joined without a space, Latin ligatures expanded and
// whitespace collapsed. Both arms use this file, so they are measured the same
// way. It imports only pdfjs-dist (pinned at `start`), never `src/`.

import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

const LINE_TOLERANCE = 2; // pt: same visual line
const ABUT_TOLERANCE = 1.5; // pt: runs this close are joined with no separator
const LIGATURES = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' };

const normalize = (text) => text.replace(/[ﬀ-ﬆ]/g, (c) => LIGATURES[c]).replace(/\s+/g, ' ').trim();

function lineText(line) {
  let out = '';
  let prev;
  for (const run of line) {
    const abuts = prev !== undefined && Math.abs(run.x - (prev.x + prev.width)) < ABUT_TOLERANCE;
    out += prev === undefined || abuts ? run.str : ` ${run.str}`;
    prev = run;
  }
  return out;
}

/** Normalized, position-ordered text of every page, and the page count. */
export async function pdfText(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes).slice(), verbosity: VerbosityLevel.ERRORS });
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent({ disableNormalization: true });
      const runs = content.items
        .filter((i) => 'str' in i && i.str !== '')
        .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width }))
        .sort((a, b) => b.y - a.y || a.x - b.x);
      const lines = [];
      for (const run of runs) {
        const line = lines.at(-1);
        if (line && line[0].y - run.y <= LINE_TOLERANCE) line.push(run);
        else lines.push([run]);
      }
      pages.push(lines.map((l) => lineText(l.sort((a, b) => a.x - b.x || b.y - a.y))).join(' '));
    }
    return { pageCount: doc.numPages, text: normalize(pages.join(' ')) };
  } finally {
    await task.destroy();
  }
}
