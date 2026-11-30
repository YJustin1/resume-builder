# Third-party software (starting point)

This project builds on the software below. It is **reused, not original work**. Everything we built is the diff from the `start` tag (`git diff --stat start..main`). At `start`, the repository contains **no application code**: only planning documents, synthetic fixtures, and the dependency manifest that pins this software.

## Direct dependencies (pinned in `package.json` / `package-lock.json`)

| Package | Version | Licence | Source | Role in this project |
|---|---|---|---|---|
| `resumed` | 7.1.0 | MIT | https://github.com/rbardini/resumed | Renders a JSON Resume document with a theme (`render`) and prints it to PDF (`pdf`, via Puppeteer). Also the starting-point CLI (`resumed export`) |
| `jsonresume-theme-even` | 0.27.0 | MIT | https://github.com/rbardini/jsonresume-theme-even | The starting point's HTML theme. Since Phase 4b (SPEC D23) the app renders with its own Jake-style theme, and Even is used only by the starting-point workflow, §7.5 Arm S and the debugging.md #1 regression test |
| `@jsonresume/schema` | 1.11.0 | MIT | https://github.com/jsonresume/jsonresume.org/tree/master/packages/schema | JSON Resume schema and validator used to validate every exported document |
| `puppeteer` | 25.18.1 | Apache-2.0 | https://github.com/puppeteer/puppeteer | Headless Chrome driver; peer dependency of `resumed` for PDF printing |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | https://github.com/mozilla/pdf.js | Reads generated PDFs back (page count for the overflow warning; text extraction in tests) |

**Transitive dependencies.** The lockfile resolves 63 packages in total: 52 MIT, 6 Apache-2.0, 4 ISC, 1 BSD-3-Clause, with no copyleft licences (checked from `package-lock.json` at `start`). Notable among them is `micromark` 2.11.4 (MIT), the Markdown parser Even uses; SPEC §3.5 reuses it for the write-time image check. The full list with versions is in `package-lock.json`.

**Runtime software that is not a package:**

- Google Chrome or Chrome for Testing, used by Puppeteer and pointed to with `PUPPETEER_EXECUTABLE_PATH`;
- Node.js 24 LTS.

## Reference material (not included in this repository)

- **jsonresume.org monorepo**, https://github.com/jsonresume/jsonresume.org at commit `7d482856f107515a5e7fcc6b1952c76bdab4aef8` (MIT). It was investigated and run locally as the **behavioural baseline**: its resume "variants" are independent full copies (EVALUATION.md §3, E11, E12). None of its code is copied here. If any of its code is later adapted (e.g. the PDF printing pattern of `packages/resume-pdf`, fallback F1), the copied file goes under `src/render/vendor/` with a header giving source URL, commit and licence, and is listed in this file.
- **Original course proposal and course guide.** Used for planning only. At the owner's decision (2026-11-28; the course materials are public) they are kept in `references/` so a fresh clone has every planning source; they are course documents, not project work or reused code.

## Later additions

Application dependencies added after `start` (for example React, Vite, an HTTP server, `parse5`, Vitest and TypeScript) are recorded below when they are added, with version, licence and role.

| Package | Version | Licence | Added in | Role |
|---|---|---|---|---|
| `typescript` (dev) | 7.0.2 | Apache-2.0 | Phase 1 | Type checking (`npm run typecheck`); sources run directly on Node 24 type stripping |
| `vitest` (dev) | 5.1.1 | MIT | Phase 1 | Test runner |
| `@types/node` (dev) | 24.19.2 | MIT | Phase 1 | Node 24 type definitions |
| `hono` | 4.13.21 | MIT | Phase 2 | HTTP routing for the local API |
| `@hono/node-server` | 2.1.11 | MIT | Phase 2 | Serves the Hono app on Node (`src/server/main.ts`) |
| `parse5` | 8.1.1 | MIT | Phase 3 | HTML parser for the runtime content policy (SPEC §3.5) on every rendered document before preview or printing, and for the printed-bullet check in tests. Brings in `entities` 9.0.0 (BSD-2-Clause) |
| `react`, `react-dom` | 19.3.1 | MIT | Phase 4 | Browser UI (`src/client/`) |
| `vite` (dev) | 8.3.7 | MIT | Phase 4 | UI dev server with the `/api` proxy (`npm run dev`) and production build (`npm run build`, served by the API server in `npm run demo`) |
| `@vitejs/plugin-react` (dev) | 6.3.0 | MIT | Phase 4 | JSX/TSX support for Vite |
| `@types/react`, `@types/react-dom` (dev) | 19.3.0 | MIT | Phase 4 | React type definitions |
| `micromark` | 2.11.4 | MIT | Phase 4b | Markdown parser for highlights, now a direct dependency (SPEC D23): the theme renders highlights with it, and the write-time checks use it (§3.5, D21). It is the version Even already pulled in, so no parser behaviour changed |

## Bundled assets and design credits (Phase 4b, SPEC D23–D24)

| Item | Version | Licence | Source | Role |
|---|---|---|---|---|
| Latin Modern Roman: regular, bold, italic, and Caps | 2.005 | GUST Font License 1.0 (LPPL 1.3c with a rename request for modified fonts) | https://ctan.org/pkg/lm (`fonts/lm/fonts/opentype/public/lm/`) | The theme's fonts, kept **unmodified** in `src/render/theme/fonts/` with the licence text and SHA-256 sums, and embedded as `data:` URLs |
| Jake's Resume (layout basis) | commit `3e64a933141a7cda3a328f0743f73a201628a4ba` | MIT, Copyright (c) Jake Gutierrez | https://github.com/jakegut/resume | The look the theme follows (`src/render/theme/index.ts`), and the structure and bullet style of the fictional demo sample `fixtures/jake-style.input.json`. No LaTeX or other code is copied; the HTML and CSS are ours, and none of the template's sample resume content is used |
