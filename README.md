# Reusable Resume Builder

A local, single-user resume builder. You keep **one library** of work experiences, projects, accomplishments, several **wording variants** per accomplishment, and skills. Each role-specific resume is a saved **configuration** that references library records rather than copying their text. Correcting a shared wording therefore updates every resume that uses it. Deleting a record that a saved resume still uses is blocked, and the affected resumes are listed. Exports are standard [JSON Resume](https://jsonresume.org) documents, rendered to HTML and PDF with reused third-party software.

**Status:** Phases 0–4b are implemented: library and integrity rules, assembly and HTTP API, rendering and export, the UI, and our own Jake-style theme (SPEC D23). The three PDF full-text goldens regenerated for that theme await owner approval; until they are approved, `npm run check` reports those 5 comparisons as failures (410 of 415 pass). Phase 5 (delivery) is under way: the baseline comparison, a fresh-clone check and the planted-fault demonstration are done, and the writeup slides are drafted in [docs/slides/](docs/slides/) (rebuilt against the final commit once the goldens are approved); a rehearsal remains. See [SPEC.md](SPEC.md) §8 and [docs/agent-log.md](docs/agent-log.md).

## Run the app

Requirements: Node.js 24 (`.nvmrc`) and Google Chrome. Tested on macOS 15 with Chrome 158, and on Linux (Ubuntu under WSL2) with Chrome for Testing 157 installed by `npx puppeteer browsers install chrome` into `~/.cache/puppeteer`.

```sh
PUPPETEER_SKIP_DOWNLOAD=1 npm ci
export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"   # macOS
export PUPPETEER_EXECUTABLE_PATH="$(ls -d ~/.cache/puppeteer/chrome/linux-*/chrome-linux64/chrome | tail -1)"   # Linux, Chrome for Testing
npm run demo:seed -- --reset   # synthetic demo database at .demo/demo.sqlite (Security, Engineering, Overflow)
# npm run demo:seed -- --reset --jake-style   # instead: a fuller fictional sample with projects, skills and education
#   (General, Cybersecurity, Systems, Software Engineering; Everything runs past one page for the overflow warning)
npm run demo                   # builds the UI; UI + API on http://127.0.0.1:5174 with the demo database
npm run dev                    # UI with live reload on http://127.0.0.1:5173 (API on 5174), personal database
npm run check                  # typecheck + all tests, including real PDF rendering and a browser smoke test
npm run check:baseline         # SPEC §7.5: the starting-point workflow vs this app on one shared correction
npm run check:baseline:start   # the same comparison in a pinned checkout of the `start` tag (needs npm registry access)
```

The personal database is `.data/library.sqlite` unless `DB_PATH` is set. Everything binds to `127.0.0.1` only.


## Starting point (third-party code)

The project starts from the JSON Resume ecosystem's **one-file-per-resume workflow**: a hand-maintained `resume.json` rendered by [`resumed`](https://github.com/rbardini/resumed) with the [Even theme](https://github.com/rbardini/jsonresume-theme-even) and validated by [`@jsonresume/schema`](https://github.com/jsonresume/jsonresume.org/tree/master/packages/schema).

- **Tag:** `start`. At this commit the repository holds only documents, synthetic fixtures and the pinned dependency manifest; there is **no application code**.
- **What is third-party:** every package in `package.json` and its lockfile. Versions, licences, sources and roles are in [THIRD_PARTY.md](THIRD_PARTY.md).
- **What we build:** everything in `git diff --stat start..main -- . ':!experiments' ':!references'`. Those two folders were moved in after `start` but are not project work: `experiments/` holds the pre-`start` feasibility spikes behind EVALUATION.md §6, and `references/` the course documents. The rest are the shared library and integrity rules, the impact analysis and resume assembler, the export pipeline around `resumed`, and the UI ([SPEC.md](SPEC.md) §2).
- **What the starting point cannot do:** keep shared content consistent across resumes. Each resume is an independent document, so correcting a wording in one leaves the others stale, and nothing prevents deleting content other resumes depend on. The full jsonresume.org platform behaves the same way: its resume "variants" are independent copies ([EVALUATION.md](EVALUATION.md) E12). SPEC.md §7.5 defines the repeatable comparison.

### Run the starting-point workflow

Requirements: Node.js 24 (`.nvmrc`) and Google Chrome.

```sh
PUPPETEER_SKIP_DOWNLOAD=1 npm ci
export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"   # macOS
mkdir -p out
npx resumed validate fixtures/security.expected.json
npx resumed export fixtures/security.expected.json --theme jsonresume-theme-even -o out/security.pdf
```

`PUPPETEER_SKIP_DOWNLOAD=1` stops Puppeteer from downloading its own browser into a user-level cache. Without a local Chrome, run `npx puppeteer browsers install chrome` instead (a user-level download of a few hundred MB).

## What we built

Everything in `git diff --stat start..HEAD`; the reused packages are listed in [THIRD_PARTY.md](THIRD_PARTY.md).

- **Library and integrity** (`src/db`, `src/core/impact.ts`): SQLite storage for the profile, education, work entries, projects, accomplishments, wording variants, skills and resume configurations; atomic writes; **restricted deletion** (a record any saved resume uses cannot be deleted, and the resumes are listed); **impact analysis** that names exactly the resumes a shared edit will change.
- **Assembly and export** (`src/core/assemble.ts`, `src/render`): resolves a configuration into a schema-valid JSON Resume document, renders it with `resumed` and our Jake-style theme (`src/render/theme`), prints a searchable PDF, counts its pages and warns past one page; a runtime content policy checks every document before preview or printing.
- **UI** (`src/client`): the Library (shared records, usage chips naming the resumes that use each one, impact confirmation, checked deletes) and the resume builder (selection, order and wording per resume, unsaved-change handling, preview and export).
- **Verification**: hand-written fixtures and expected outputs (`fixtures/`), a PDF text, order and overflow oracle with planted-fault self-tests (`tests/`), and the baseline comparison (`baseline/`).

## Changes from the proposal

- **Theme:** the proposal reused the Even theme. At the owner's request the app now renders with its own theme in the layout of Jake's resume (SPEC D23–D25); Even remains only for the starting-point workflow and the baseline comparison. The fixed-template fallback was not needed.
- **Scope added by the updated requirements:** project entries, per-resume skills, and a page-count warning on PDF export.
- **Shared-record rules made explicit:** restricted deletion (FR-03) and impact analysis before every shared edit (FR-04); see the deletion entry in [docs/decisions.md](docs/decisions.md).
- **Text semantics:** JSON Resume 1.11 declares inline Markdown in highlights, and the theme interprets it; this is documented as a limitation rather than rendered as literal text (D9, T16b).
- **Not included:** LaTeX output (optional in the proposal), `basics.summary` (D17), tag filtering.

## Limitations

- Inline Markdown in a wording is interpreted when printed (`**x**` prints bold `x`, a link prints its text); text that would print nothing is refused on save (D9, D21, T16b).
- No version history, and no concurrent-edit detection: with the app open in two tabs, the last save wins.
- One theme; no automatic fitting to one page (the PDF export warns instead).
- Profile and education are global to every resume; no per-resume headline or summary.
- No import of existing resumes; local and single-user only.

## Evidence

- [docs/decisions.md](docs/decisions.md): the decisions with their alternatives, commits, checks and results (deletion policy, reuse vs fork, PDF extraction, theme).
- [docs/evidence/baseline.txt](docs/evidence/baseline.txt): the measured baseline tables from both runs.
- [docs/evidence/planted-fault.txt](docs/evidence/planted-fault.txt): a reversible fault in `impactOf` failing the deletion checks, then passing once restored (SPEC §7.4).
- [docs/debugging.md](docs/debugging.md): real bugs with symptom, diagnosis, fix and check.
- [docs/agent-log.md](docs/agent-log.md): each phase's instruction, agent work, reviews and actual test results.

## Credits

Built by Justin Ye with Claude Code (Claude Opus 5.5) as the coding agent and OpenAI Codex as the independent reviewer; [docs/agent-log.md](docs/agent-log.md) records who did what. Reused software, the Latin Modern fonts (GUST Font License) and the layout basis, Jake Gutierrez's [resume template](https://github.com/jakegut/resume) (MIT), are credited in [THIRD_PARTY.md](THIRD_PARTY.md).

## Documents

- [SPEC.md](SPEC.md): the implementation contract (v2): decisions, components, data model, behaviour, API, verification cases, phases.
- [EVALUATION.md](EVALUATION.md): the investigation of JSON Resume, the feasibility experiments and the architecture decision.
- [fixtures/README.md](fixtures/README.md): the synthetic test fixtures and their approval status.
- [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md): the app UI's product context and design system.
- [THIRD_PARTY.md](THIRD_PARTY.md): reused software and attribution.

## Data policy

The repository holds synthetic data only. Personal databases (`.data/`), demo databases (`.demo/`) and generated exports (`out/`) are gitignored. No course homework is included. The two public course documents the project is planned against (the proposal and the course guide) are kept in `references/` at the owner's decision (2026-11-28); see SPEC §13.
