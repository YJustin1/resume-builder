// Checks an existing PDF (out/<file>) against a fixture PDF oracle using pdf.js, position-sorted and stream order.
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const [file, oraclePath] = process.argv.slice(2);
const doc = await getDocument({ data: new Uint8Array(readFileSync(new URL(`../out/${file}`, import.meta.url))), isEvalSupported: false }).promise;
let text = '';
for (let n = 1; n <= doc.numPages; n++) text += ' ' + (await (await doc.getPage(n)).getTextContent()).items.filter((i) => 'str' in i).map((i) => i.str).join(' ');
const t = text.replace(/\s+/g, ' ').trim();
const o = JSON.parse(readFileSync(oraclePath, 'utf8'));
const bad = [];
let last = -1;
for (const s of o.orderedBullets) { const c = t.split(s).length - 1, at = t.indexOf(s); if (c !== 1 || at <= last) bad.push(`${c}x/${at}: ${s.slice(0, 40)}`); last = at; }
for (const s of o.absentText) if (t.includes(s)) bad.push(`present: ${s}`);
const pages = doc.numPages, pageOk = o.pageCount ? pages === o.pageCount : pages >= o.minPages;
console.log(`${file}: pages=${pages} pageOk=${pageOk} bullets/absent ${bad.length ? 'FAIL ' + bad.join('; ') : 'PASS'}`);
