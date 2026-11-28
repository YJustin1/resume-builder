// E6: does sorting pdf.js text runs by position (page, top-to-bottom, left-to-right) recover visual
// reading order, so a check can assert each bullet sits under the right experience header?
// Usage: node scripts/layout-order.mjs <name> '<json array of strings expected in visual order>'
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const [name, seqJson] = process.argv.slice(2);
const pdf = readFileSync(new URL(`../out/${name}.pdf`, import.meta.url));
const doc = await getDocument({ data: new Uint8Array(pdf), isEvalSupported: false }).promise;
const norm = (s) => s.replace(/\s+/g, ' ').trim();
let streamText = '';
let layoutText = '';
for (let n = 1; n <= doc.numPages; n++) {
  const items = (await (await doc.getPage(n)).getTextContent()).items.filter((i) => 'str' in i && i.str);
  streamText += ' ' + items.map((i) => i.str).join(' ');
  const sorted = [...items].sort((a, b) => (Math.abs(b.transform[5] - a.transform[5]) > 2
    ? b.transform[5] - a.transform[5] : a.transform[4] - b.transform[4]));
  layoutText += ' ' + sorted.map((i) => i.str).join(' ');
}
const check = (label, text) => {
  const t = norm(text);
  const at = JSON.parse(seqJson).map((s) => t.indexOf(s));
  const ok = at.every((p, i) => p >= 0 && (i === 0 || p > at[i - 1]));
  console.log(`[${name}] ${label}: ${ok ? 'PASS' : 'FAIL'} offsets=${JSON.stringify(at)}`);
};
check('stream order  ', streamText);
check('position order', layoutText);
