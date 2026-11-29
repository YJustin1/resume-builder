// Test-only rendering adapters: the real pipeline, instrumented so a test can
// see the document handed to the renderer (same-object rule, §7.3), the exact
// HTML handed to the printer (printed-bullet check), and whether the printer
// was invoked at all (T26). An optional `inject` rewrites the theme's HTML
// before the content policy and the printer (oracle self-tests 2, 3).

import type { JsonResume } from '../../src/core/assemble.ts';
import { createRenderer, resumedBackend, type RenderBackend, type Renderer } from '../../src/render/adapter.ts';
import { attr, parseHtml, textContent } from '../../src/render/dom.ts';
import { normalizeText } from './pdf.ts';

export interface Probe {
  renderer: Renderer;
  /** Every document passed to the HTML renderer, in call order. */
  rendered: JsonResume[];
  /** Every HTML string passed to the printer, in call order. */
  printed: string[];
}

export function probeRenderer(options: { inject?: (html: string) => string; base?: Partial<RenderBackend> } = {}): Probe {
  const base: RenderBackend = { ...resumedBackend, ...options.base };
  const probe: Probe = { rendered: [], printed: [], renderer: undefined as unknown as Renderer };
  probe.renderer = createRenderer({
    html: async (resume) => {
      probe.rendered.push(structuredClone(resume));
      const html = await base.html(resume);
      return options.inject ? options.inject(html) : html;
    },
    print: async (html, resume) => {
      probe.printed.push(html);
      return base.print(html, resume);
    },
  });
  return probe;
}

// ---------------------------------------------------------------- structural fault injection (§7.3 "Mutation mechanics")

export interface Item {
  start: number;
  end: number;
  text: string;
  /** True for a highlight (inside a <ul class="highlights">). */
  highlight: boolean;
}

/** Every top-level <li> (no <li> ancestor), in document order, with its source span. */
export function topLevelItems(html: string): Item[] {
  const out: Item[] = [];
  const walk = (node: any, inLi: boolean, inHighlights: boolean) => {
    const tag = node.tagName as string | undefined;
    if (tag === 'li' && !inLi) {
      const loc = node.sourceCodeLocation;
      out.push({ start: loc.startOffset, end: loc.endOffset, text: normalizeText(textContent(node)), highlight: inHighlights });
    }
    const classes = tag === 'ul' ? (attr(node, 'class') ?? '').split(/\s+/) : [];
    for (const child of node.childNodes ?? []) walk(child, inLi || tag === 'li', inHighlights || classes.includes('highlights'));
  };
  walk(parseHtml(html, true, true), false, false);
  return out;
}

/**
 * A recorded HTML rewrite: `inject` applies it (for probeRenderer), and
 * `applied` keeps the top-level <li> texts before and after, so a self-test can
 * assert that its fault really happened before trusting the oracle's verdict.
 */
export interface Mutation {
  inject: (html: string) => string;
  applied: { before: string[]; after: string[] }[];
}

function mutation(rewrite: (html: string, items: Item[]) => string): Mutation {
  const m: Mutation = {
    applied: [],
    inject: (html) => {
      const items = topLevelItems(html);
      const out = rewrite(html, items);
      m.applied.push({ before: items.map((i) => i.text), after: topLevelItems(out).map((i) => i.text) });
      return out;
    },
  };
  return m;
}

const highlights = (items: Item[]) => {
  const h = items.filter((i) => i.highlight);
  if (h.length === 0) throw new Error('no highlight <li> in the theme output');
  return h;
};

/** Insert markup just before the first highlight list item. */
export function insertBeforeFirstHighlight(markup: string): Mutation {
  return mutation((html, items) => {
    const at = highlights(items)[0]!.start;
    return html.slice(0, at) + markup + html.slice(at);
  });
}

/** Remove the highlight list item whose text is `text`. */
export function dropHighlight(text: string): Mutation {
  return mutation((html, items) => {
    const item = highlights(items).find((i) => i.text === normalizeText(text));
    if (!item) throw new Error(`no highlight "${text}" to drop`);
    return html.slice(0, item.start) + html.slice(item.end);
  });
}

/** Swap the first two highlight list items (by source span). */
export function swapFirstTwoHighlights(): Mutation {
  return mutation((html, items) => {
    const [a, b] = highlights(items);
    if (!a || !b) throw new Error('fewer than two highlights to swap');
    const ah = html.slice(a.start, a.end);
    const bh = html.slice(b.start, b.end);
    return html.slice(0, a.start) + bh + html.slice(a.end, b.start) + ah + html.slice(b.end);
  });
}
