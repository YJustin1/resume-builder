// Rendering adapter (SPEC §3.2 steps 2–5). One interface for the HTML preview
// and the PDF export, so both use the same rendering of the same document:
//
//   resume ──backend.html──▶ HTML ──neutralize links──content policy──▶ preview
//                                        └──backend.print──▶ PDF bytes ──pdf.js──▶ page count
//
// The backend (resumed.render + the Jake-style theme, resumed.pdf + Puppeteer) can be replaced
// in tests: T14 injects a failing one, and the oracle self-tests insert markup
// between rendering and printing. The content policy is not part of the
// backend and always runs.

import * as jake from './theme/index.ts';
import { pdf as resumedPdf, render as resumedRender } from 'resumed';
import { ServiceError } from '../core/errors.ts';
import { rendersNoText } from '../core/fields.ts';
import type { JsonResume } from '../core/assemble.ts';
import { countPages } from './pages.ts';
import { enforceContentPolicy, neutralizeLinks } from './policy.ts';
import { printSessions, type PrintSession } from './puppeteer-tracked.ts';
import type { Browser } from 'puppeteer';

export interface PrintedPdf {
  bytes: Uint8Array;
  /** Counted from the generated PDF bytes, never estimated from HTML (FR-06, D11). */
  pageCount: number;
  /** The exact HTML string passed to the printer (SPEC §7.3, printed-bullet check). */
  printedHtml: string;
}

export interface Renderer {
  renderHtml(resume: JsonResume): Promise<string>;
  renderPdf(resume: JsonResume): Promise<PrintedPdf>;
}

export interface RenderBackend {
  html(resume: JsonResume): Promise<string>;
  print(html: string, resume: JsonResume): Promise<Uint8Array>;
}

type ResumedResume = Parameters<typeof resumedRender>[0];
type ResumedTheme = Parameters<typeof resumedRender>[1];
const theme = jake as unknown as ResumedTheme;

/**
 * D20: launch, page load, font wait and print each give up after this long.
 * RB_PRINT_TIMEOUT_MS overrides it (the test suite raises it, because many
 * parallel Chrome instances on a loaded machine are slower than one print).
 */
export const PRINT_TIMEOUT_MS = Number(process.env.RB_PRINT_TIMEOUT_MS) || 15_000;
const TRACKED_PUPPETEER = new URL('./puppeteer-tracked.ts', import.meta.url).href;

export interface PrinterOptions {
  timeoutMs?: number;
  /** Extra Chrome flags (tests: the offline and black-holed-network proxies). */
  args?: string[];
  /** Test hook: every browser launched for this print. */
  onBrowser?: (browser: Browser) => void;
}

/**
 * `resumed.pdf` with Puppeteer loaded through puppeteer-tracked.ts, so every
 * browser it launches is closed afterwards even when printing throws (D20).
 */
export function resumedPrinter(options: PrinterOptions = {}): RenderBackend['print'] {
  return async (html, resume) => {
    const session: PrintSession = { timeoutMs: options.timeoutMs ?? PRINT_TIMEOUT_MS, browsers: [] };
    try {
      return await printSessions.run(session, () =>
        resumedPdf(html, resume as unknown as ResumedResume, theme, { moduleName: TRACKED_PUPPETEER, args: options.args ?? [] }),
      );
    } finally {
      for (const browser of session.browsers) {
        options.onBrowser?.(browser);
        if (browser.connected) await browser.close().catch(() => browser.process()?.kill('SIGKILL'));
      }
    }
  };
}

/**
 * The pinned pipeline. Paper is Puppeteer's default, Letter; the exported JSON
 * never carries meta.pdfRenderOptions. Chrome comes from PUPPETEER_EXECUTABLE_PATH.
 */
export const resumedBackend: RenderBackend = {
  html: async (resume) => resumedRender(resume as unknown as ResumedResume, theme),
  print: resumedPrinter(),
};

const renderFailed = (message: string, cause: unknown) => new ServiceError('RENDER_FAILED', message, undefined, cause);

export function createRenderer(overrides: Partial<RenderBackend> = {}): Renderer {
  const backend: RenderBackend = { ...resumedBackend, ...overrides };

  async function renderHtml(resume: JsonResume): Promise<string> {
    let html: unknown;
    try {
      html = await backend.html(resume);
    } catch (error) {
      throw renderFailed('rendering the resume to HTML failed', error);
    }
    if (typeof html !== 'string' || html.trim() === '') throw renderFailed('the theme produced no HTML', html);
    // Page margins and unbroken bullets are the theme's own print CSS (§3.6, D19 as revised by D23).
    const page = neutralizeLinks(html);
    enforceContentPolicy(page); // first: an image-only bullet is a policy violation (409), not an empty one
    // D21 backstop for stored rows that bypassed write validation: a highlight
    // the theme would render as nothing is refused, never silently dropped (FR-06).
    for (const entry of [...resume.work, ...(resume.projects ?? [])]) {
      for (const h of (entry.highlights as string[] | undefined) ?? []) {
        if (rendersNoText(h)) {
          throw new ServiceError('RENDER_FAILED', `a selected bullet would print nothing (Markdown with no visible text): ${JSON.stringify(h)}; edit its wording`);
        }
      }
    }
    return page;
  }

  async function renderPdf(resume: JsonResume): Promise<PrintedPdf> {
    const printedHtml = await renderHtml(resume);
    let bytes: Uint8Array;
    try {
      bytes = await backend.print(printedHtml, resume);
    } catch (error) {
      throw renderFailed('printing the PDF failed', error);
    }
    let pageCount: number;
    try {
      pageCount = await countPages(bytes);
    } catch (error) {
      throw renderFailed('the generated PDF could not be read', error);
    }
    if (!Number.isInteger(pageCount) || pageCount < 1) throw renderFailed('the generated PDF has no pages', pageCount);
    return { bytes, pageCount, printedHtml };
  }

  return { renderHtml, renderPdf };
}
