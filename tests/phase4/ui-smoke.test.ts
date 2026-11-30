// Browser smoke test (SPEC §7.2, Phase 4 gate): the built UI, served by the
// real API server over HTTP, driven in headless Chrome through the flows the
// SPEC lists: library creation, saving, a deletion conflict, the impact
// prompt, and export with the overflow warning. Data is the demo composition
// (primary + overflow fixtures) in an isolated in-memory database.

import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, type ServerType } from '@hono/node-server';
import puppeteer, { type Browser, type Page } from 'puppeteer';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadFixture } from '../../src/db/seed.ts';
import type { Library } from '../../src/db/library.ts';
import { createApp, UI_CSP } from '../../src/server/app.ts';
import { freshLibrary, readFixture } from '../support/harness.ts';

// Generous: PDF rendering under a loaded machine can take tens of seconds.
const STEP = 150_000;
let dir: string;
let lib: Library;
let server: ServerType;
let base: string;
let browser: Browser;
let page: Page;
const consoleErrors: string[] = [];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'rb-ui-'));
  await build({
    configFile: fileURLToPath(new URL('../../vite.config.ts', import.meta.url)),
    build: { outDir: join(dir, 'ui'), emptyOutDir: true },
    logLevel: 'error',
  });
  lib = freshLibrary('primary.input.json');
  const { profile: _same, ...overflow } = readFixture('overflow.input.json');
  loadFixture(lib, overflow);
  const app = createApp(lib, { uiDir: join(dir, 'ui') });
  await new Promise<void>((resolve) => {
    server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 }, (info) => {
      base = `http://127.0.0.1:${info.port}`;
      resolve();
    });
  });
  browser = await puppeteer.launch();
  page = await browser.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(String(e)));
  const cdp = await page.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(dir, 'downloads') });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await new Promise((resolve) => server?.close(resolve));
  rmSync(dir, { recursive: true, force: true });
});

const button = (name: string) => page.locator(`::-p-aria([name="${name}"][role="button"])`);
const textbox = (name: string) => page.locator(`::-p-aria([name="${name}"][role="textbox"])`);
const combobox = (name: string) => page.locator(`::-p-aria([name="${name}"][role="combobox"])`);
const waitForText = (text: string) => page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 90_000 }, text);
/** The UI shortens long labels the same way (LibraryView). */
const short = (t: string) => (t.length > 50 ? `${t.slice(0, 47)}…` : t);
async function waitForFile(path: string) {
  for (let i = 0; i < 100; i++) {
    try {
      if (readdirSync(join(path, '..')).includes(path.split('/').pop()!)) return;
    } catch {
      // directory not created yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no file ${path}`);
}
/**
 * Hold the first request matching each "METHOD /path" until its release
 * function is called (delayed responses for the race tests). settled(key)
 * resolves when the browser reports that request finished or failed (an
 * aborted fetch fails), so tests wait for the outcome instead of sleeping.
 * Call stop() after.
 */
async function hold(keys: string[]) {
  type Req = import('puppeteer').HTTPRequest;
  const keyOf = (req: Req) => `${req.method()} ${new URL(req.url()).pathname}`;
  const release: Record<string, () => void> = {};
  const gates = new Map<string, Promise<void>>(keys.map((k) => [k, new Promise<void>((r) => (release[k] = r))]));
  const held = new Map<Req, string>();
  const settle: Record<string, (outcome: 'finished' | 'failed') => void> = {};
  const outcomes = new Map(keys.map((k) => [k, new Promise<'finished' | 'failed'>((r) => (settle[k] = r))]));
  const onRequest = async (req: Req) => {
    const key = keyOf(req);
    const gate = gates.get(key);
    gates.delete(key);
    if (gate) {
      held.set(req, key);
      await gate;
    }
    await req.continue().catch(() => undefined); // the page may have aborted it meanwhile
  };
  const onFinished = (req: Req) => held.has(req) && settle[held.get(req)!]!('finished');
  const onFailed = (req: Req) => held.has(req) && settle[held.get(req)!]!('failed');
  await page.setRequestInterception(true);
  page.on('request', onRequest);
  page.on('requestfinished', onFinished);
  page.on('requestfailed', onFailed);
  return {
    release: (key: string) => release[key]!(),
    settled: (key: string) => outcomes.get(key)!,
    stop: async () => {
      page.off('request', onRequest);
      page.off('requestfinished', onFinished);
      page.off('requestfailed', onFailed);
      await page.setRequestInterception(false);
    },
  };
}
/** :disabled also covers controls disabled by an enclosing <fieldset disabled>; the .disabled property does not. */
const isDisabled = (sel: string) => page.$eval(sel, (b) => b.matches(':disabled'));
const ariaButton = (name: string) => `::-p-aria([name="${name}"][role="button"])`;

async function replaceText(name: string, value: string) {
  await textbox(name).click({ count: 3 });
  await page.keyboard.press('Backspace');
  await textbox(name).fill(value);
}

describe('UI smoke test (built client, real API, headless Chrome)', () => {
  it('serves the built UI with its CSP and loads the library without errors', async () => {
    const res = await page.goto(`${base}/#/library`);
    expect(res?.headers()['content-security-policy']).toBe(UI_CSP);
    await waitForText('Shared library');
    await waitForText('Northwind Lab');
  }, STEP);

  it('recovers when the API is still starting (503 API_STARTING from the dev launcher) (review round 3, 13)', async () => {
    let refused = 0;
    const onRequest = async (req: import('puppeteer').HTTPRequest) => {
      if (refused < 2 && new URL(req.url()).pathname === '/api/library') {
        refused++;
        await req.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'API_STARTING', message: 'The local API server is still starting.' } }) });
        return;
      }
      await req.continue();
    };
    await page.setRequestInterception(true);
    page.on('request', onRequest);
    const logged = consoleErrors.length;
    try {
      await page.reload();
      await waitForText('Northwind Lab');
    } finally {
      page.off('request', onRequest);
      await page.setRequestInterception(false);
    }
    expect(refused).toBe(2);
    // Chrome logs each deliberate 503; drop exactly those so the final console check stays strict.
    const during = consoleErrors.splice(logged);
    const expected503 = 'Failed to load resource: the server responded with a status of 503 (Service Unavailable)';
    expect(during.filter((e) => e === expected503)).toHaveLength(2);
    consoleErrors.push(...during.filter((e) => e !== expected503));
    expect(await page.evaluate(() => document.body.innerText)).not.toContain('still starting');
  }, STEP);

  it('library creation: add a skill', async () => {
    await button('+ Add skill').click();
    await textbox('Skill *').fill('TypeScript');
    await textbox('Keywords (one per line)').fill('Node.js\nReact');
    await button('Create').click();
    await waitForText('TypeScript · Node.js, React');
    expect(lib.listSkills()).toEqual([expect.objectContaining({ name: 'TypeScript', keywords: ['Node.js', 'React'] })]);
  }, STEP);

  it('impact prompt: editing a shared wording names exactly the affected resume, then saves on confirm', async () => {
    await button('Edit wording “Documented access review findings for the team.”').click();
    await replaceText('Wording (printed as a bullet) *', 'Documented and shared access review findings with the team.');
    await button('Save wording').click();
    await page.waitForSelector('dialog[open]');
    const dialog = await page.$eval('dialog[open]', (d) => (d as HTMLElement).innerText);
    expect(dialog).toContain('Change a shared record?');
    expect(dialog).toContain('Security');
    expect(dialog).not.toContain('r-security'); // IDs only where two names collide
    expect(dialog).not.toContain('Engineering');
    await button('Save and update 1 resume').click();
    await waitForText('Documented and shared access review findings with the team.');
    expect(lib.getVariant('v21').text).toBe('Documented and shared access review findings with the team.');
  }, STEP);

  it('impact prompt also for an edit that changes no saved resume (FR-01); cancelling changes nothing', async () => {
    await button('Edit skill TypeScript').click();
    await replaceText('Level', 'Advanced');
    await button('Save').click();
    await page.waitForSelector('dialog[open]');
    expect(await page.$eval('dialog[open]', (d) => (d as HTMLElement).innerText)).toContain('No saved resume’s export changes');
    await button('Cancel').click();
    expect(lib.listSkills()[0]!.level).toBeUndefined();
    await button('Save').click();
    await page.waitForSelector('dialog[open]');
    await page.locator('dialog[open] ::-p-aria([name="Save"][role="button"])').click();
    await waitForText('TypeScript · Advanced');
    expect(lib.listSkills()[0]!.level).toBe('Advanced');
  }, STEP);

  it('deletion conflict: a referenced wording is not deleted and the resumes are named', async () => {
    await button(`Delete wording “${short('Reviewed alert patterns to identify suspicious requests.')}”`).click();
    await waitForText('cannot be deleted');
    const alert = await page.$eval('[role="alert"]', (d) => (d as HTMLElement).innerText);
    expect(alert).toContain('Security');
    expect(alert).toContain('Nothing was changed');
    // Each listed resume is a link that opens it (critique 2026-11-29, P1).
    expect(await page.$eval('[role="alert"] a', (a) => [a.textContent, a.getAttribute('href')])).toEqual(['Security', '#/resumes/r-security']);
    expect(await page.$('dialog[open]')).toBeNull(); // blocked before any confirmation
    expect(lib.getVariant('v11').text).toBe('Reviewed alert patterns to identify suspicious requests.');
    await page.locator('[role="alert"] a').click();
    await page.waitForFunction(() => document.querySelector('.resume-list button[aria-current="true"]')?.textContent === 'Security');
    expect(await page.evaluate(() => location.hash)).toBe('#/resumes'); // the open request is consumed
  }, STEP);

  it('saving: reorder a bullet in Security, see it unsaved, save; switching with unsaved changes asks first', async () => {
    await page.goto(`${base}/#/resumes`);
    await button('Security').click();
    await waitForText('This resume only');
    await button('Move bullet 2 of Northwind Lab up').click();
    await waitForText('Unsaved changes');
    expect(await page.$eval('::-p-aria([name="Preview"][role="button"])', (b) => (b as HTMLButtonElement).disabled)).toBe(true);
    await button('Save resume').click();
    await waitForText('Saved “Security”. Other resumes are unchanged.');
    expect(lib.getResume('r-security').experiences[0]!.bullets.map((b) => b.variantId)).toEqual(['v11', 'v21']);
    expect(lib.getResume('r-engineering').experiences[1]!.bullets.map((b) => b.variantId)).toEqual(['v12']);

    await button('Move bullet 2 of Northwind Lab up').click(); // unsaved again
    await button('Engineering').click();
    await page.waitForSelector('dialog[open]');
    expect(await page.$eval('dialog[open]', (d) => (d as HTMLElement).innerText)).toContain('has unsaved changes');
    await button('Discard changes').click();
    await waitForText('Harbor Studio');
    expect(lib.getResume('r-security').experiences[0]!.bullets.map((b) => b.variantId)).toEqual(['v11', 'v21']);
  }, STEP);

  it('pending open and save lock the editor, so a late response cannot overwrite newer edits (review, 3)', async () => {
    const held = await hold(['GET /api/resumes/r-security', 'PUT /api/resumes/r-security']);
    try {
      const moveUp = ariaButton('Move bullet 2 of Northwind Lab up');
      await button('Security').click(); // from Engineering; its GET is held
      await waitForText('Opening…');
      expect(await isDisabled(ariaButton('Engineering'))).toBe(true);
      held.release('GET /api/resumes/r-security');
      await waitForText('Northwind Lab');
      await page.waitForFunction(() => !document.body.innerText.includes('Opening…'));

      await button('Move bullet 2 of Northwind Lab up').click();
      await button('Save resume').click(); // its PUT is held
      await waitForText('Saving…');
      expect(await isDisabled(moveUp)).toBe(true); // no edits while the save is pending
      expect(await isDisabled(ariaButton('Engineering'))).toBe(true);
      held.release('PUT /api/resumes/r-security');
      await waitForText('Saved “Security”.');
      expect(await isDisabled(moveUp)).toBe(false);
      expect(lib.getResume('r-security').experiences[0]!.bullets.map((b) => b.variantId)).toEqual(['v21', 'v11']);
    } finally {
      await held.stop();
    }
  }, STEP);

  it('a new bullet needs an explicit wording choice', async () => {
    await button('Security').click();
    await combobox('Add a bullet to Harbor Studio').fill('a4'); // option values are IDs
    expect(await isDisabled(ariaButton('Add bullet to Harbor Studio'))).toBe(true);
    await combobox('Wording for the new bullet').fill('v41');
    await button('Add bullet to Harbor Studio').click();
    await waitForText('Unsaved changes');
    await button('Discard changes').click();
  }, STEP);

  it('export with the overflow warning: switching is locked while it renders; the warning shows and the PDF downloads (review, 10)', async () => {
    await button('Overflow').click();
    await waitForText('Overflow Lab');
    const held = await hold(['GET /api/resumes/r-overflow/export/pdf']);
    try {
      await button('Download PDF').click();
      await waitForText('Rendering PDF…');
      expect(await isDisabled(ariaButton('Security'))).toBe(true); // the warning cannot end up under another resume
      held.release('GET /api/resumes/r-overflow/export/pdf');
      await page.waitForFunction(() => /Warning: this PDF is \d+ pages long\./.test(document.body.innerText), { timeout: 120_000 });
    } finally {
      await held.stop();
    }
    const pages = Number(/this PDF is (\d+) pages long/.exec(await page.evaluate(() => document.body.innerText))![1]);
    expect(pages).toBeGreaterThanOrEqual(2);
    await waitForFile(join(dir, 'downloads', 'resume-r-overflow.pdf'));
    expect(await isDisabled(ariaButton('Security'))).toBe(false);
  }, STEP);

  it('changing the draft while a PDF is pending cancels it and says so (Codex rb-ux-audit, 1)', async () => {
    await page.goto(`${base}/#/resumes`);
    await button('Engineering').click();
    await waitForText('Harbor Studio');
    const key = 'GET /api/resumes/r-engineering/export/pdf';
    const held = await hold([key]);
    try {
      await button('Download PDF').click();
      await waitForText('Rendering PDF…');
      await button('Move Software Intern, Harbor Studio down').click(); // the draft changes while the PDF is pending
      await waitForText('so it was cancelled');
      held.release(key);
      expect(await held.settled(key)).toBe('failed'); // aborted, not rendered and downloaded later
    } finally {
      await held.stop();
    }
    expect(readdirSync(join(dir, 'downloads'))).not.toContain('resume-r-engineering.pdf');
    const text = await page.evaluate(() => document.body.innerText);
    expect(text).not.toContain('PDF exported');
    expect(text).not.toContain('Rendering PDF…');
    await button('Discard changes').click();
  }, STEP);

  it('a pending export invalidated by a library edit is cancelled: no download, no stale result (review, 10)', async () => {
    await button('Security').click();
    await waitForText('Northwind Lab');
    const held = await hold(['GET /api/resumes/r-security/export/pdf']);
    try {
      await button('Download PDF').click();
      await waitForText('Rendering PDF…');
      await page.goto(`${base}/#/library`); // same document: only the hash changes
      await button('Edit skill TypeScript').click();
      await replaceText('Level', 'Expert');
      await button('Save').click();
      await page.waitForSelector('dialog[open]');
      await page.locator('dialog[open] ::-p-aria([name="Save"][role="button"])').click();
      await waitForText('TypeScript · Expert');
      held.release('GET /api/resumes/r-security/export/pdf');
      expect(await held.settled('GET /api/resumes/r-security/export/pdf')).toBe('failed');
    } finally {
      await held.stop();
    }
    expect(readdirSync(join(dir, 'downloads'))).not.toContain('resume-r-security.pdf');
    await page.goto(`${base}/#/resumes`);
    const text = await page.evaluate(() => document.body.innerText);
    expect(text).not.toContain('PDF exported');
    expect(text).not.toContain('Rendering PDF…');
    expect(await isDisabled(ariaButton('Overflow'))).toBe(false);
  }, STEP);

  it('leaving the Resumes view during an export cancels it: no unseen download, warning or error (review round 3, 10)', async () => {
    await page.goto(`${base}/#/resumes`);
    await button('Engineering').click();
    await waitForText('Harbor Studio');
    const held = await hold(['GET /api/resumes/r-engineering/export/pdf']);
    try {
      await button('Download PDF').click();
      await waitForText('Rendering PDF…');
      await page.goto(`${base}/#/library`); // no edit: just look at the library
      await waitForText('Shared library');
      held.release('GET /api/resumes/r-engineering/export/pdf');
      expect(await held.settled('GET /api/resumes/r-engineering/export/pdf')).toBe('failed');
    } finally {
      await held.stop();
    }
    expect(readdirSync(join(dir, 'downloads'))).not.toContain('resume-r-engineering.pdf');
    await page.goto(`${base}/#/resumes`);
    const text = await page.evaluate(() => document.body.innerText);
    expect(text).not.toMatch(/PDF exported|Rendering PDF…|Warning: this PDF/);
    expect(await isDisabled(ariaButton('Security'))).toBe(false);
    expect(await isDisabled(ariaButton('Download PDF'))).toBe(false); // later exports still work
  }, STEP);

  it('choices deleted in the Library meanwhile cannot be added by a stale ID (verification, 3)', async () => {
    await page.goto(`${base}/#/resumes`);
    await button('Engineering').click();
    await waitForText('Harbor Studio');
    await combobox('Add a bullet to Northwind Lab').fill('a2'); // a2: v21 (used by Security) and v22 (unused)
    await combobox('Wording for the new bullet').fill('v22');
    await combobox('Work entry to add').fill('e3'); // Unused Lab
    expect(await isDisabled(ariaButton('Add bullet to Northwind Lab'))).toBe(false);
    expect(await isDisabled(ariaButton('Add work entry'))).toBe(false);

    await page.goto(`${base}/#/library`);
    await button(`Delete wording “Automated collection of access review evidence.”`).click();
    await page.waitForSelector('dialog[open]');
    // Irreversible: Cancel has the focus, so Enter cannot delete (critique 2026-11-29, P2).
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Cancel');
    await page.locator('dialog[open] ::-p-aria([name="Delete wording"][role="button"])').click();
    await page.waitForFunction(() => !document.body.innerText.includes('Automated collection of access review evidence.'));
    await button('Delete Unused Lab').click();
    await page.locator('dialog[open] ::-p-aria([name="Delete work entry"][role="button"])').click();
    await page.waitForFunction(() => !document.body.innerText.includes('Unused Lab'));

    await page.goto(`${base}/#/resumes`);
    expect(await isDisabled(ariaButton('Add bullet to Northwind Lab'))).toBe(true); // a2 still has v21, but v22 is gone
    expect(await page.$eval('::-p-aria([name="Wording for the new bullet"][role="combobox"])', (s) => (s as HTMLSelectElement).value)).toBe('');
    // Overflow Lab is still addable, but the stale Unused Lab choice is dropped.
    expect(await page.$eval('::-p-aria([name="Work entry to add"][role="combobox"])', (s) => (s as HTMLSelectElement).value)).toBe('');
    expect(await isDisabled(ariaButton('Add work entry'))).toBe(true);
    expect(lib.snapshot().variants.has('v22')).toBe(false);
  }, STEP);

  it('a record’s Edit and Delete stay locked while its save is pending (verification, 4)', async () => {
    await page.goto(`${base}/#/library`);
    const edit = `Edit wording “${short('Documented and shared access review findings with the team.')}”`;
    await button(edit).click();
    await replaceText('Wording (printed as a bullet) *', 'Documented and shared access review findings with the whole team.');
    const held = await hold(['PATCH /api/variants/v21']);
    try {
      await button('Save wording').click();
      await page.waitForSelector('dialog[open]');
      await page.locator('dialog[open] ::-p-aria([name="Save and update 1 resume"][role="button"])').click();
      await page.waitForFunction(() => document.querySelector('fieldset[disabled]') !== null);
      expect(await isDisabled(ariaButton(edit.replace(/^Edit /, 'Cancel editing ')))).toBe(true); // open form: the toggle reads "Cancel edit"
      held.release('PATCH /api/variants/v21');
      await waitForText('Documented and shared access review findings with the whole team.');
    } finally {
      await held.stop();
    }
    expect(lib.getVariant('v21').text).toBe('Documented and shared access review findings with the whole team.');
  }, STEP);

  it('a draft bullet whose wording is deleted shows that, and saving asks for a replacement (verification round 2, 6)', async () => {
    const kept = lib.createVariant('a4', { text: 'Kept the release checklist current.' });
    await page.goto(`${base}/#/resumes`);
    await page.reload(); // pick up the new wording
    await button('Security').click();
    await waitForText('Harbor Studio');
    await combobox('Add a bullet to Harbor Studio').fill('a4');
    await combobox('Wording for the new bullet').fill('v41');
    await button('Add bullet to Harbor Studio').click();
    await waitForText('Unsaved changes');

    await page.goto(`${base}/#/library`);
    await button('Delete wording “Maintained an internal deployment checklist.”').click(); // unused by saved resumes
    await page.locator('dialog[open] ::-p-aria([name="Delete wording"][role="button"])').click();
    await page.waitForFunction(() => !document.body.innerText.includes('Maintained an internal deployment checklist.'));

    await page.goto(`${base}/#/resumes`);
    const select = '::-p-aria([name="Wording for bullet 2 of Harbor Studio"][role="combobox"])';
    expect(await page.$eval(select, (s) => (s as HTMLSelectElement).selectedOptions[0]!.textContent)).toBe('Deleted wording — choose another');
    await button('Save resume').click();
    await waitForText('Choose a replacement for one bullet whose wording was deleted.');
    expect(lib.getResume('r-security').experiences[1]!.bullets).toHaveLength(1); // nothing saved
    await combobox('Wording for bullet 2 of Harbor Studio').fill(kept.id);
    await button('Save resume').click();
    await waitForText('Saved “Security”.');
    expect(lib.getResume('r-security').experiences[1]!.bullets.map((b) => b.variantId)).toEqual(['v31', kept.id]);
  }, STEP);

  it('a pending profile save locks the profile form (review, 11)', async () => {
    await page.goto(`${base}/#/library`);
    await button('Edit profile').click(); // the profile starts as a one-line summary
    await replaceText('Headline', 'Security Engineer');
    const held = await hold(['PATCH /api/profile']);
    try {
      await button('Save profile').click();
      await page.waitForSelector('dialog[open]');
      expect(await page.$eval('dialog[open]', (d) => (d as HTMLElement).innerText)).toContain('Security');
      await page.locator('dialog[open] ::-p-aria([name="Save and update 3 resumes"][role="button"])').click();
      await waitForText('Saving…');
      expect(await page.$eval('::-p-aria([name="Headline"][role="textbox"])', (i) => i.matches(':disabled'))).toBe(true);
      held.release('PATCH /api/profile');
      await waitForText('Profile saved.');
    } finally {
      await held.stop();
    }
    expect(lib.getProfile()?.label).toBe('Security Engineer');
    await waitForText('Security Engineer'); // the summary shows the saved headline
    await button('Edit profile').click();
    expect(await page.$eval('::-p-aria([name="Headline"][role="textbox"])', (i) => (i as HTMLInputElement).value)).toBe('Security Engineer');
  }, STEP);

  it('the wording field wraps, and Enter submits instead of adding a line break (Codex rb-ux-audit, 5)', async () => {
    await page.goto(`${base}/#/library`);
    await button('Edit wording “Built a request analysis workflow for service t…”').click();
    const field = '::-p-aria([name="Wording (printed as a bullet) *"][role="textbox"])';
    expect(await page.$eval(field, (t) => t.tagName)).toBe('TEXTAREA');
    await page.$eval(field, (t) => {
      const area = t as HTMLTextAreaElement;
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
    });
    await page.keyboard.type(' now');
    // An Enter that confirms input-method composition must not submit (Codex rb-ux-audit, 7).
    await page.$eval(field, (t) => t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
    await new Promise((r) => setTimeout(r, 300));
    expect(await page.$('dialog[open]')).toBeNull();
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog[open]'); // the form submitted: the impact prompt opened
    // The modal makes the page behind it inert (out of the accessibility tree), so read the field by CSS.
    expect(await page.$eval('form.record-form textarea', (t) => (t as HTMLTextAreaElement).value)).toMatch(/telemetry\. now$/);
    await page.locator('dialog[open] ::-p-aria([name="Cancel"][role="button"])').click();
    await button('Cancel editing wording “Built a request analysis workflow for service t…”').click(); // leave no unsaved form behind
  }, STEP);

  it('unsaved library input makes leaving the page ask; an open form says Cancel edit (Codex rb-ux-audit, 2)', async () => {
    // Its own page: a reload of the shared page while another test's form is still
    // closing would raise a real "leave site?" prompt, which is this feature working.
    const p = await browser.newPage();
    try {
      await p.goto(`${base}/#/library`);
      await p.waitForFunction(() => document.body.innerText.includes('Shared library'));
      // Whether leaving would ask. React adds or removes the handler in an effect
      // just after rendering, so wait for the expected state instead of sampling once.
      const leavingAsks = (expected: boolean) =>
        p.waitForFunction((want) => {
          const e = new Event('beforeunload', { cancelable: true });
          dispatchEvent(e);
          return e.defaultPrevented === want;
        }, {}, expected);
      await leavingAsks(false);
      await p.locator(ariaButton('+ Add skill')).click();
      await p.locator('::-p-aria([name="Skill *"][role="textbox"])').fill('Rust');
      await leavingAsks(true);
      await p.locator('form.record-form ::-p-aria([name="Cancel"][role="button"])').click();
      await leavingAsks(false);

      await p.locator(ariaButton('Edit skill TypeScript')).click();
      expect(await p.$(ariaButton('Cancel editing skill TypeScript'))).not.toBeNull(); // closing discards, and says so
      await p.locator(ariaButton('Cancel editing skill TypeScript')).click();
      await p.waitForSelector(ariaButton('Edit skill TypeScript'));
      await leavingAsks(false);
    } finally {
      await p.close();
    }
  }, STEP);

  it('a long resume jumps to Preview and export and back (Codex rb-ux-audit, 3)', async () => {
    const p = await browser.newPage();
    try {
      await p.setViewport({ width: 1440, height: 900 });
      await p.goto(`${base}/#/resumes`);
      await p.locator(ariaButton('Overflow')).click();
      await p.waitForSelector('#resume-name');
      await p.locator(ariaButton('Preview and export')).click();
      await p.waitForFunction(() => document.activeElement?.id === 'output-h');
      expect(await p.evaluate(() => scrollY)).toBeGreaterThan(1000); // past the 48 bullets
      await p.locator(ariaButton('Back to editing')).click();
      await p.waitForFunction(() => document.activeElement?.id === 'resume-name');
    } finally {
      await p.close();
    }
  }, STEP);

  it('focus follows create and delete, and both are announced (Codex rb-ux-audit, 4)', async () => {
    const p = await browser.newPage();
    try {
      await p.goto(`${base}/#/library`);
      await p.waitForFunction(() => document.body.innerText.includes('Shared library'));
      const focused = () => p.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return el?.labels?.[0]?.textContent ?? el?.textContent ?? '';
      });
      const announced = () => p.$eval('p.visually-hidden[role="status"]', (e) => e.textContent?.trim());

      await p.locator(ariaButton('+ Add skill')).click();
      expect(await focused()).toBe('Skill *'); // the form opens with focus in its first field
      await p.locator('form.record-form ::-p-aria([name="Cancel"][role="button"])').click();
      await p.waitForFunction(() => document.activeElement?.textContent === '+ Add skill'); // and returns it on close

      await p.locator(ariaButton('+ Add skill')).click();
      await p.keyboard.type('Go');
      await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.body.innerText.includes('Go'));
      await p.waitForFunction(() => document.activeElement?.textContent === '+ Add skill');
      expect(await announced()).toBe('Added skill.');

      await p.locator(ariaButton('Delete skill Go')).click();
      await p.locator('dialog[open] ::-p-aria([name="Delete skill"][role="button"])').click();
      await p.waitForFunction(() => document.activeElement?.textContent === '+ Add skill'); // not dropped to <body>
      expect(await announced()).toBe('Deleted skill.');
    } finally {
      await p.close();
    }
  }, STEP);

  it('collapsing a long entry keeps an open edit form and its unsaved text (Codex rb-theme-jake-code, 1)', async () => {
    const overflow = [...lib.snapshot().entries.values()].find((e) => e.name === 'Overflow Lab')!;
    const count = [...lib.snapshot().accomplishments.values()].filter((a) => a.entryId === overflow.id).length;
    expect(count).toBeGreaterThan(8); // starts collapsed
    await page.goto(`${base}/#/library`);
    await button(`Show ${count} accomplishments`).click();
    const card = `article[aria-label="${overflow.position}, ${overflow.name}"]`;
    await page.$eval(`${card} .variant .controls button`, (b) => (b as HTMLButtonElement).click()); // Edit on its first wording
    const input = `${card} form.record-form textarea`; // the wording field wraps (a single-line value)
    await page.waitForSelector(input);
    await page.$eval(input, (i) => {
      const t = i as HTMLTextAreaElement;
      t.focus();
      t.setSelectionRange(t.value.length, t.value.length); // type at the end
    });
    await page.keyboard.type(' (unsaved draft)');
    await button(`Hide ${count} accomplishments`).click();
    expect(await page.$eval(`${card} [id^="acc-"]`, (d) => (d as HTMLElement).hidden)).toBe(true);
    await button(`Show ${count} accomplishments`).click();
    expect(await page.$eval(input, (i) => (i as HTMLTextAreaElement).value)).toMatch(/ \(unsaved draft\)$/);
    await page.locator(`${card} form.record-form ::-p-aria([name="Cancel"][role="button"])`).click();
  }, STEP);

  it('an entry that drops to the collapse threshold while collapsed shows its contents (Codex rb-deep-audit, 3)', async () => {
    const entry = lib.createEntry('project', { name: 'Threshold Project' });
    const ids = Array.from({ length: 9 }, (_, i) => lib.createAccomplishment('project', entry.id, { fact: `Threshold fact ${i + 1}.` }).id);
    const p = await browser.newPage(); // a fresh load that sees the new entry, with no other test's form open
    try {
      await p.goto(`${base}/#/library`);
      await p.locator(ariaButton('Show 9 accomplishments')).click();
      await p.locator(ariaButton('Hide 9 accomplishments')).click();
      // Deleted elsewhere (another tab); this tab learns of it on its next refresh.
      lib.deleteRecord('accomplishment', ids[8]!);
      await p.locator(ariaButton('Edit Threshold Project')).click();
      const name = 'article[aria-label="Threshold Project"] form.record-form input'; // Name, its first field
      await p.waitForSelector(name);
      await p.$eval(name, (i) => ((i as HTMLInputElement).value = ''));
      await p.locator(name).fill('Threshold Project 2');
      await p.locator('form.record-form ::-p-aria([name="Save"][role="button"])').click();
      await p.locator('dialog[open] ::-p-aria([name="Save"][role="button"])').click();
      const card = 'article[aria-label="Threshold Project 2"]';
      await p.waitForSelector(card);
      expect(await p.$(`${card} .disclosure`)).toBeNull(); // eight need no disclosure…
      expect(await p.$eval(`${card} [id^="acc-"]`, (d) => (d as HTMLElement).hidden)).toBe(false); // …so they cannot stay hidden
    } finally {
      await p.close();
      lib.deleteRecord('project', entry.id);
    }
  }, STEP);

  it('a malformed resume link (#/resumes/%) is ignored, not a crash (Codex rb-theme-jake-code, 3)', async () => {
    const before = consoleErrors.length;
    await page.goto(`${base}/#/resumes/%`);
    await waitForText('Saved resumes');
    expect(consoleErrors.slice(before)).toEqual([]);
  }, STEP);

  it('preview: the saved resume renders in a sandboxed iframe', async () => {
    await page.goto(`${base}/#/resumes`);
    await button('Security').click();
    await button('Preview').click();
    const frame = await page.waitForSelector('iframe[title="Resume preview"]');
    expect(await frame!.evaluate((f) => f.getAttribute('sandbox'))).toBe('');
  }, STEP);

  it('no console errors or uncaught exceptions', () => {
    // The theme has no script (D23), so nothing is blocked and nothing is logged.
    expect(consoleErrors).toEqual([]);
  });

  it('a failed first load offers Retry, not a dead end (Codex audit rb-cleanup-audit, 3)', async () => {
    // Its own page: the deliberate 500 must not reach the shared console-error check.
    const p = await browser.newPage();
    try {
      // Every library load fails until Retry (StrictMode in the test build loads twice on mount).
      let fail = true;
      await p.setRequestInterception(true);
      p.on('request', (req) => {
        if (fail && new URL(req.url()).pathname === '/api/library') {
          void req.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'ASSEMBLY_FAILED', message: 'boom' } }) });
        } else void req.continue();
      });
      await p.goto(`${base}/#/library`);
      await p.waitForFunction(() => document.body.innerText.includes('Could not load the library'));
      expect(await p.$(ariaButton('Dismiss'))).toBeNull(); // nothing loaded to fall back on
      fail = false;
      await p.locator(ariaButton('Retry')).click();
      await p.waitForFunction(() => document.body.innerText.includes('Shared library'));
      expect(await p.$('[role="alert"]')).toBeNull();
    } finally {
      await p.close();
    }
  }, STEP);

  it('a saved edit whose reload fails drops the old preview and pauses editing until Retry succeeds (Codex audits rb-cleanup-audit, 3; rb-deep-audit, 2)', async () => {
    const p = await browser.newPage();
    try {
      let failLoads = false;
      await p.setRequestInterception(true);
      p.on('request', (req) => {
        if (failLoads && req.method() === 'GET' && new URL(req.url()).pathname === '/api/library') {
          void req.respond({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'ASSEMBLY_FAILED', message: 'boom' } }) });
        } else void req.continue();
      });
      await p.goto(`${base}/#/resumes`);
      await p.locator(ariaButton('Security')).click();
      await p.locator(ariaButton('Preview')).click();
      await p.waitForSelector('iframe[title="Resume preview"]');

      failLoads = true; // the PATCH below succeeds; the reload after it fails
      await p.evaluate(() => (location.hash = '#/library'));
      await p.locator(ariaButton('Edit skill TypeScript')).click();
      const level = '::-p-aria([name="Level"][role="textbox"])';
      await p.$eval(level, (i) => ((i as HTMLInputElement).value = ''));
      await p.locator(level).fill('Lead');
      await p.locator(ariaButton('Save')).click();
      await p.waitForSelector('dialog[open]');
      await p.locator('dialog[open] ::-p-aria([name="Save"][role="button"])').click();
      await p.waitForFunction(() => document.body.innerText.includes('Could not load the library'));
      expect(lib.listSkills()[0]!.level).toBe('Lead'); // the write was committed

      // The library on screen still shows the old level: it cannot be edited or
      // dismissed until a reload succeeds.
      expect(await p.$eval('main .views', (v) => (v as HTMLElement).inert)).toBe(true);
      expect(await p.$(ariaButton('Dismiss'))).toBeNull();

      await p.evaluate(() => (location.hash = '#/resumes'));
      await p.waitForFunction(() => document.querySelector('.resume-list button[aria-current="true"]')?.textContent === 'Security');
      expect(await p.$('iframe[title="Resume preview"]')).toBeNull();

      failLoads = false;
      await p.locator(ariaButton('Retry')).click();
      await p.waitForFunction(() => !document.querySelector('[role="alert"]') && !(document.querySelector('main .views') as HTMLElement).inert);
      await p.evaluate(() => (location.hash = '#/library'));
      await p.waitForFunction(() => document.body.innerText.includes('Lead'));
    } finally {
      await p.close();
    }
  }, STEP);

  it('the preview iframe sandbox blocks scripts (test-only document in the same iframe)', async () => {
    // §3.5 rule 4. Even's own <script> used to prove this; the theme has none, so
    // the test loads a document with an inline script into the same iframe.
    const before = consoleErrors.length;
    await page.$eval('iframe[title="Resume preview"]', (f) => {
      (f as HTMLIFrameElement).srcdoc = '<!doctype html><script>document.title = "ran"</script>';
    });
    const blocked = /^Blocked script execution in 'about:srcdoc' because the document's frame is sandboxed/;
    for (const start = Date.now(); Date.now() - start < 5_000 && !consoleErrors.slice(before).some((e) => blocked.test(e)); ) {
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(consoleErrors.slice(before)).toEqual([expect.stringMatching(blocked)]);
    expect(await page.$eval('iframe[title="Resume preview"]', (f) => f.getAttribute('sandbox'))).toBe('');
  }, STEP);
});
