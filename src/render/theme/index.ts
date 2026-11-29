// Jake-style JSON Resume theme (SPEC §3.6, D23–D25). The layout follows
// jakegut/resume (MIT, commit 3e64a93); the HTML and CSS are written here, no
// LaTeX runs and no code is copied. resumed calls render() like any theme.
//
// Contract highlights:
// - pure: same document, same string (no clock, no locale APIs);
// - one <style>, no <script>/<link>/<img>, no resource-loading attributes;
// - every value is HTML-escaped as plain text, except highlights, which go
//   through micromark 2.11.4 (the parser the write-time checks use);
// - top-level <li> elements are exactly: contacts, work highlights, project
//   highlights, skill keywords (D18). Separators come from CSS.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// micromark 2.x is CommonJS; its typings do not model a default import.
const micromark = createRequire(import.meta.url)('micromark') as (markdown: string) => string;

interface Doc {
  basics: Record<string, string | undefined>;
  work: Entry[];
  education?: Education[];
  projects?: Entry[];
  skills?: Skill[];
}
interface Entry {
  name?: string;
  position?: string;
  location?: string;
  url?: string;
  startDate?: string;
  endDate?: string;
  highlights?: string[];
}
interface Education {
  institution?: string;
  area?: string;
  studyType?: string;
  startDate?: string;
  endDate?: string;
}
interface Skill {
  name?: string;
  keywords?: string[];
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `YYYY` → `YYYY`; `YYYY-MM` and `YYYY-MM-DD` → `Mon YYYY` (the day is not printed). */
export function formatDate(date: string): string {
  const m = /^(\d{4})(?:-(\d{2})(?:-\d{2})?)?$/.exec(date);
  if (!m) return date; // the schema subset (D16) never gets here; print as stored rather than drop
  return m[2] === undefined ? m[1]! : `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** `start – end`, `start – Present`, `end`, or null (U+2013 with single spaces). */
export function formatRange(start?: string, end?: string): string | null {
  if (start !== undefined) return `${formatDate(start)} – ${end !== undefined ? formatDate(end) : 'Present'}`;
  return end !== undefined ? formatDate(end) : null;
}

/** micromark output for a highlight, with a single wrapping <p> removed. */
export function highlightHtml(text: string): string {
  const html = micromark(text);
  const single = /^<p>([\s\S]*)<\/p>\s*$/.exec(html);
  return single && !single[1]!.includes('<p>') ? single[1]! : html;
}

/** The phone's tel: target: digits only, keeping a leading +. */
export const telHref = (phone: string): string => `tel:${phone.trim().startsWith('+') ? '+' : ''}${phone.replace(/\D/g, '')}`;

/** The URL as shown: no leading http:// or https://, no single trailing slash (as Even showed it). */
export const urlText = (url: string): string => url.replace(/^https?:\/\//i, '').replace(/\/$/, '');

const link = (href: string, text: string) => `<a href="${escapeHtml(href)}">${text}</a>`;
const right = (text: string | undefined | null) => (text ? `<span class="r">${escapeHtml(text)}</span>` : '');
const row = (left: string, rightText?: string | null, cls = 'row') => `<div class="${cls}"><span class="l">${left}</span>${right(rightText)}</div>`;
const items = (values: string[], cls: string) => (values.length ? `<ul class="${cls}">${values.map((v) => `<li>${v}</li>`).join('')}</ul>` : '');

function header(b: Doc['basics']): string {
  const contacts: string[] = [];
  if (b.phone) contacts.push(link(telHref(b.phone), escapeHtml(b.phone)));
  if (b.email) contacts.push(link(`mailto:${b.email}`, escapeHtml(b.email)));
  if (b.url) contacts.push(link(b.url, escapeHtml(urlText(b.url))));
  return [
    '<header>',
    `<h1>${escapeHtml(b.name ?? '')}</h1>`,
    b.label ? `<p class="label">${escapeHtml(b.label)}</p>` : '',
    items(contacts, 'contacts'),
    '</header>',
  ].join('');
}

const section = (title: string, body: string[]) => (body.length ? `<section><h2>${title}</h2>${body.join('')}</section>` : '');
const named = (e: { name?: string; url?: string }) => (e.url ? link(e.url, escapeHtml(e.name ?? '')) : escapeHtml(e.name ?? ''));
const highlights = (e: Entry) => items((e.highlights ?? []).map(highlightHtml), 'highlights');

function education(e: Education): string {
  const degree = e.studyType && e.area ? `${e.studyType} in ${e.area}` : (e.studyType ?? e.area);
  const dates = formatRange(e.startDate, e.endDate);
  const second = degree || dates ? row(degree ? `<em>${escapeHtml(degree)}</em>` : '', dates, 'row sub') : '';
  return `<div class="entry"><div class="head">${row(`<strong>${escapeHtml(e.institution ?? '')}</strong>`)}${second}</div></div>`;
}

function work(e: Entry): string {
  const first = row(`<strong>${escapeHtml(e.position ?? '')}</strong>`, formatRange(e.startDate, e.endDate));
  const second = row(`<em>${named(e)}</em>`, e.location, 'row sub');
  return `<div class="entry"><div class="head">${first}${second}</div>${highlights(e)}</div>`;
}

function project(e: Entry): string {
  return `<div class="entry"><div class="head">${row(`<strong>${named(e)}</strong>`, formatRange(e.startDate, e.endDate))}</div>${highlights(e)}</div>`;
}

function skill(s: Skill): string {
  const keywords = (s.keywords ?? []).map(escapeHtml);
  const name = `<strong>${escapeHtml(s.name ?? '')}</strong>`;
  return `<div class="skill">${keywords.length ? `${name}: ${items(keywords, 'keywords')}` : name}</div>`;
}

// ------------------------------------------------------------------ fonts and styles (D24)

const FONT_FILES: [family: string, file: string, weight: string, style: string][] = [
  ['LM Roman', 'lmroman10-regular.otf', 'normal', 'normal'],
  ['LM Roman', 'lmroman10-bold.otf', 'bold', 'normal'],
  ['LM Roman', 'lmroman10-italic.otf', 'normal', 'italic'],
  ['LM Roman Caps', 'lmromancaps10-regular.otf', 'normal', 'normal'],
];

const FONT_FACES = FONT_FILES.map(([family, file, weight, style]) => {
  const data = readFileSync(new URL(`./fonts/${file}`, import.meta.url)).toString('base64');
  return `@font-face{font-family:"${family}";src:url(data:font/otf;base64,${data}) format("opentype");font-weight:${weight};font-style:${style}}`;
}).join('\n');

const SERIF = 'Georgia, "Times New Roman", serif';

// Small caps come only from the Caps face (never font-variant or text-transform),
// so the PDF text keeps the stored case (§3.6, verified by the D24 spike).
const STYLES = `${FONT_FACES}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact}
body{margin:0;font-family:"LM Roman",${SERIF};font-size:11pt;line-height:1.2;color:#000}
a{color:inherit;text-decoration:none}
header{text-align:center;margin-bottom:4pt}
h1{font-family:"LM Roman Caps",${SERIF};font-weight:normal;font-size:24pt;margin:0 0 2pt}
.label{margin:0 0 2pt}
ul{margin:0;padding:0}
.contacts{list-style:none;font-size:10pt}
.contacts li{display:inline}
.contacts li+li::before{content:"|";margin:0 0.5em}
.contacts a{text-decoration:underline}
section{margin-top:6pt}
h2{font-family:"LM Roman Caps",${SERIF};font-weight:normal;font-size:13pt;margin:0 0 4pt;padding-bottom:1pt;border-bottom:0.6pt solid #000;break-after:avoid}
.entry{margin:0 0 5pt}
.head{break-inside:avoid;break-after:avoid}
.row{display:flex;justify-content:space-between;gap:12pt}
.row .r{white-space:nowrap}
.sub{font-size:10pt;font-style:italic}
.sub .r{font-style:italic}
.highlights{padding-left:18pt;margin-top:2pt;font-size:10pt}
.highlights li{margin:0 0 1pt;break-inside:avoid}
.skill{font-size:10pt;margin:0 0 1pt}
.keywords{display:inline;list-style:none}
.keywords li{display:inline}
.keywords li+li::before{content:", "}
@page{margin:0.5in}
@media screen{body{background:#e8e8e8}main{width:8.5in;min-height:11in;margin:0 auto;padding:0.5in;background:#fff}}
@media print{main{width:auto;padding:0}}`;

export function render(resume: Doc): string {
  const b = resume.basics;
  const body = [
    header(b),
    section('Education', (resume.education ?? []).map(education)),
    section('Experience', resume.work.map(work)),
    section('Projects', (resume.projects ?? []).map(project)),
    section('Technical Skills', (resume.skills ?? []).map(skill)),
  ].join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(b.name ?? '')}</title><style>${STYLES}</style></head><body><main>${body}</main></body></html>`;
}
