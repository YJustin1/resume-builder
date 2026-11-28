// E2-E5: JSON Resume -> schema validation -> HTML (resumed.render + even) -> PDF (system Chrome via
// playwright-core) -> text extraction (pdfjs-dist) -> oracle checks.
// Usage: node scripts/render-pdf.mjs <name> [oracle.json]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { render } from 'resumed';
const even = await import(process.env.THEME ?? "jsonresume-theme-even");
import { chromium } from 'playwright-core';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const { validate } = require('@jsonresume/schema');
const [name, oraclePath] = process.argv.slice(2);
const OUT = new URL('../out/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const resume = JSON.parse(readFileSync(new URL(`../inputs/${name}.json`, import.meta.url), 'utf8'));

// Schema validation (bundled jsonschema-based validator in @jsonresume/schema).
await new Promise((res) => validate(resume, (err, ok) => {
  console.log(`[${name}] schema valid:`, ok, err ? JSON.stringify(err).slice(0, 300) : '');
  res();
}));

const html = await render(resume, even);
writeFileSync(new URL(`${name}.html`, OUT), html);
console.log(`[${name}] html bytes:`, html.length,
  '| <script in html:', /<script/i.test(html),
  '| external refs:', [...new Set([...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map((m) => new URL(m[1]).host))].join(',') || 'none');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ctx = await browser.newContext({ javaScriptEnabled: false });
const requests = [];
ctx.on('request', (r) => { if (!r.url().startsWith('data:')) requests.push(r.url()); });
if (process.env.OFFLINE) await ctx.route('**/*', (r) => r.request().url().startsWith('http') ? r.abort() : r.continue());
const page = await ctx.newPage();
await page.setContent(html, { waitUntil: 'networkidle' });
const pdf = await page.pdf({ format: 'Letter', printBackground: true });
await browser.close();
writeFileSync(new URL(`${name}.pdf`, OUT), pdf);
console.log(`[${name}] pdf bytes:`, pdf.length, '| network requests during print:', requests.length, requests.slice(0, 5));

// Extract per-page text in page order.
const doc = await getDocument({ data: new Uint8Array(pdf), isEvalSupported: false }).promise;
const pages = [];
for (let n = 1; n <= doc.numPages; n++) {
  const tc = await (await doc.getPage(n)).getTextContent();
  pages.push(tc.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join(''));
}
await doc.loadingTask?.destroy?.();
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const joined = norm(pages.join(' '));
writeFileSync(new URL(`${name}.txt`, OUT), pages.map((p, i) => `--- page ${i + 1} ---\n${p}`).join('\n'));
console.log(`[${name}] pages:`, doc.numPages);

if (!oraclePath) process.exit(0);
const oracle = JSON.parse(readFileSync(oraclePath, 'utf8'));
const count = (hay, needle) => hay.split(needle).length - 1;
const problems = [];
const ordered = (label, list) => {
  let last = -1;
  for (const s of list.map(norm)) {
    const c = count(joined, s);
    const at = joined.indexOf(s);
    if (c !== 1) problems.push(`${label} count=${c}: ${s.slice(0, 60)}`);
    else if (at <= last) problems.push(`${label} out of order: ${s.slice(0, 60)}`);
    last = Math.max(last, at);
  }
};
ordered('header', oracle.orderedHeaders ?? []);
ordered('bullet', oracle.orderedBullets ?? []);
for (const s of oracle.absentText ?? []) if (joined.includes(norm(s))) problems.push(`present but should be absent: ${s}`);
if (oracle.pageCount !== undefined && doc.numPages !== oracle.pageCount) problems.push(`pageCount ${doc.numPages} != ${oracle.pageCount}`);
if (oracle.minPages !== undefined && doc.numPages < oracle.minPages) problems.push(`pages ${doc.numPages} < ${oracle.minPages}`);
console.log(`[${name}] oracle ${oraclePath.split('/').pop()}:`, problems.length ? 'FAIL' : 'PASS');
for (const p of problems) console.log('   ', p);
