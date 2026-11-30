// T28: the Jake-style theme contract (SPEC §3.6, D23–D25), checked against the
// hand-written fixtures/theme.expected.json. Most cases call render() directly;
// the offline and font cases export through the HTTP API and the real printer.

import { createServer, type Server } from 'node:http';
import type { Socket } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import puppeteer from 'puppeteer';
import { getDocument, VerbosityLevel, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { resumedPrinter } from '../../src/render/adapter.ts';
import { elements, parseHtml, textContent } from '../../src/render/dom.ts';
import { loadFixture } from '../../src/db/seed.ts';
import { render } from '../../src/render/theme/index.ts';
import { freshLibrary, readFixture } from '../support/harness.ts';
import { Api } from '../support/http.ts';
import { hrefs, listItems, marginProblems, occurrences, printedBulletProblems } from '../support/pdf.ts';
import { probeRenderer } from '../support/render.ts';

const T28 = readFixture('theme.expected.json');
const base = () => structuredClone(T28.base);
const doc = (patch: (d: any) => void) => {
  const d = base();
  patch(d);
  return d;
};
const tree = (html: string) => [...elements(parseHtml(html))];
const bodyText = (html: string) => textContent(tree(html).find((e) => e.tagName === 'body')!);
const tagTexts = (html: string, tag: string) => tree(html).filter((e) => e.tagName === tag).map((e) => textContent(e).trim());
const count = (html: string, tag: string) => tree(html).filter((e) => e.tagName === tag).length;
const TIMEOUT = 60_000;

describe('T28 theme contract: markup (render() directly)', () => {
  it('is deterministic', () => {
    expect(render(base())).toBe(render(base()));
  });

  it('is one document with one <style>, no <script> or <link>, a title and lang="en"', () => {
    const html = render(base());
    for (const [tag, n] of Object.entries(T28.structure.elementCounts)) expect(count(html, tag), tag).toBe(n);
    expect(tagTexts(html, 'title')).toEqual([T28.structure.title]);
    expect(tree(html).find((e) => e.tagName === 'html')!.attrs).toContainEqual({ name: 'lang', value: T28.structure.lang });
  });

  it.each(T28.dates.map((c: any) => [c.printed ?? '(none)', c]) as [string, any][])('date range: %s', (_, c) => {
    const html = render(
      doc((d) => {
        delete d.work[0].startDate;
        delete d.work[0].endDate;
        if (c.startDate) d.work[0].startDate = c.startDate;
        if (c.endDate) d.work[0].endDate = c.endDate;
      }),
    );
    const text = bodyText(html);
    if (c.printed === null) {
      expect(text).not.toContain('–');
      expect(text).not.toContain('Present');
    } else {
      expect(occurrences(text, c.printed)).toBe(1);
    }
  });

  it.each(T28.contacts.map((c: any, i: number) => [i, c]) as [number, any][])('contact line %s', (_, c) => {
    const html = render(doc((d) => (d.basics = c.basics)));
    const header = tree(html).find((e) => e.tagName === 'header')!;
    const items = [...elements(header)].filter((e) => e.tagName === 'li').map((e) => textContent(e));
    expect(items).toEqual(c.items);
    expect(hrefs(html, 'header')).toEqual(c.hrefs);
    if (c.items.length === 0) expect([...elements(header)].some((e) => e.tagName === 'ul')).toBe(false);
  });

  it('prints the label between the name and the contacts', () => {
    const text = bodyText(render(doc((d) => (d.basics = T28.label.basics))));
    const at = T28.label.textOrder.map((s: string) => text.indexOf(s));
    expect(at.every((i: number) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it.each(T28.education.map((c: any) => [c.degree ?? '(institution only)', c]) as [string, any][])('education degree: %s', (_, c) => {
    const text = bodyText(render(doc((d) => (d.education = [c.item]))));
    expect(occurrences(text, c.item.institution)).toBe(1);
    if (c.degree === null) expect(text).not.toMatch(/ in |BS|Computer Science/);
    else expect(occurrences(text, c.degree)).toBe(1);
  });

  it('skills: keywords are the last top-level <li> items; names in order; level not printed', () => {
    const html = render(doc((d) => (d.skills = T28.skills.skills)));
    const highlights = base().work[0].highlights.length;
    expect(listItems(html).slice(highlights)).toEqual(T28.skills.topLevelItemsAfterHighlights);
    const text = bodyText(html);
    const at = T28.skills.skillNamesInOrder.map((s: string) => text.lastIndexOf(s));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const s of T28.skills.absentText) expect(text).not.toContain(s);
  });

  it('sections: Education, Experience, Projects, Technical Skills', () => {
    expect(tagTexts(render(readFixture(T28.sectionOrder.document)), 'h2')).toEqual(T28.sectionOrder.headings);
  });

  it('empty sections are absent', () => {
    const headings = tagTexts(render(base()), 'h2');
    expect(headings).toEqual(T28.emptySections.presentHeadings);
    for (const h of T28.emptySections.absentHeadings) expect(headings).not.toContain(h);
  });

  it('escapes every non-highlight field as plain text', () => {
    const v = T28.escaping.value;
    const html = render(
      doc((d) => {
        d.basics.label = v;
        Object.assign(d.work[0], { name: v, position: v, location: v });
        d.skills = [{ name: 'Tools', keywords: [v] }];
      }),
    );
    expect(occurrences(bodyText(html), v)).toBe(T28.escaping.fields.length);
    expect(count(html, 'b')).toBe(0);
  });

  it.each(T28.highlights.map((c: any) => [c.text, c]) as [string, any][])('highlight Markdown %s stays one top-level item', (_, c) => {
    const html = render(doc((d) => (d.work[0].highlights = [c.text])));
    expect(listItems(html)).toEqual(c.topLevelItems);
    const li = tree(html).find((e) => e.tagName === 'li')!;
    if (c.nestedListInsideItem) expect([...elements(li)].filter((e) => e.tagName === 'ul')).toHaveLength(1);
    if (c.itemContainsElement) expect([...elements(li)].some((e) => e.tagName === c.itemContainsElement)).toBe(true);
  });

  it('top-level <li> order: contacts, work highlights, project highlights, skill keywords', () => {
    const d = readFixture(T28.topLevelItemOrder.document);
    expect(printedBulletProblems(render(d), d)).toEqual([]);
  });
});

describe('T28 theme contract: printing', () => {
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = createServer((_req, res) => res.destroy()); // a dead proxy: every request fails
    server.on('connect', (_req, socket: Socket) => socket.destroy());
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as { port: number }).port;
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it(
    'a Security export through a dead proxy succeeds, and the page itself requests nothing but its data: fonts',
    async () => {
      const print = resumedPrinter({ args: [`--proxy-server=127.0.0.1:${port}`, '--proxy-bypass-list=<-loopback>'] });
      const probe = probeRenderer({ base: { print } });
      const res = await new Api(freshLibrary('primary.input.json'), probe).exportPdf('r-security');
      expect(res.status).toBe(200);
      // Chrome's own background services (component updater, time sync) also try
      // the proxy whatever the page is, so the proxy count is not the measure.
      // The page's requests are: load the exact printed HTML and record them.
      const browser = await puppeteer.launch({ args: [`--proxy-server=127.0.0.1:${port}`, '--proxy-bypass-list=<-loopback>'] });
      try {
        const page = await browser.newPage();
        const urls: string[] = [];
        page.on('request', (r) => urls.push(r.url()));
        await page.setContent(probe.printed.at(-1)!);
        await page.evaluate(() => document.fonts.ready);
        await page.pdf();
        expect(urls.filter((u) => !u.startsWith('data:'))).toEqual([]);
        expect(urls.length).toBe(4); // the four embedded Latin Modern faces
      } finally {
        await browser.close();
      }
    },
    TIMEOUT,
  );

  it(
    'text too long for its line wraps inside the margins: nothing is clipped, shrunk or lost',
    async () => {
      // Valid input the API accepts: an unbroken email, URL, location and wording.
      const input = readFixture('primary.input.json');
      const word = (seed: string, n: number) => Array.from({ length: n }, (_, i) => seed[i % seed.length]).join('');
      const email = `${word('reviewer', 90)}@example.com`;
      const url = `https://example.com/${word('portfolio', 140)}`;
      const location = word('Northwindcity', 120);
      const wording = word('Unbrokenwording', 500);
      input.profile = { ...input.profile, email, url, phone: '+1 555 0100' };
      input.experiences[0].location = location;
      input.variants.find((v: { id: string }) => v.id === 'v11').text = wording;
      const lib = freshLibrary();
      loadFixture(lib, input);
      const { pdf } = await new Api(lib).printed('r-security');
      expect(marginProblems(pdf)).toEqual([]);
      // Chrome scales an over-wide page down to fit, which would pass the margin
      // check: the name line's baseline, set by its 24pt size, must not move.
      const normal = await new Api(freshLibrary('primary.input.json')).printed('r-security');
      expect(Math.abs(pdf.geometry[0]!.topBaseline - normal.pdf.geometry[0]!.topBaseline)).toBeLessThan(0.01);
      const unspaced = pdf.text.replace(/\s/g, '');
      for (const value of [email, url.replace(/^https:\/\//, ''), location, wording]) expect(unspaced).toContain(value);
    },
    TIMEOUT,
  );

  it(
    'the printed PDF uses exactly the embedded Latin Modern faces',
    async () => {
      const { bytes } = await new Api(freshLibrary('primary.input.json')).printed('r-security');
      const task = getDocument({ data: new Uint8Array(bytes), verbosity: VerbosityLevel.ERRORS, fontExtraProperties: true });
      const names = new Set<string>();
      try {
        const pdf = await task.promise;
        for (let n = 1; n <= pdf.numPages; n++) {
          const page = await pdf.getPage(n);
          const ops = await page.getOperatorList();
          ops.fnArray.forEach((fn, i) => {
            if (fn === OPS.setFont) names.add(String(page.commonObjs.get(ops.argsArray[i][0]).name).replace(/^[A-Z]{6}\+/, ''));
          });
        }
      } finally {
        await task.destroy(); // also when extraction throws
      }
      expect([...names].sort()).toEqual(T28.fonts.pdfFontNames);
    },
    TIMEOUT,
  );
});
