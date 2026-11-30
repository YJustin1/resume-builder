# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary design audience: the course demo audience.** The instructor and graders watch a live demonstration of about 20 minutes (SPEC §10). They have to see, without narration, which records are shared across resumes, which changes affect only one resume, and which resumes an edit or deletion would reach.

**Product user:** a single applicant running the app locally. They keep near-identical resumes for different roles (the demo data uses Security, Engineering and Software Engineering roles) and want one source of truth for their experience instead of a stack of diverging copies.

## Product Purpose

A local, single-user resume builder. It separates three things that resume files mix together: professional facts, alternative wordings of each accomplishment (**wording variants**), and the selections each resume makes. The user keeps one library of work experiences, projects, accomplishments, wording variants, skills, education and a profile. Each named resume is a saved **configuration** that references library records and never copies their text. Exports are schema-valid JSON Resume documents, rendered to HTML and a searchable PDF.

Success means the user can:

- build two or more resumes from the same library, each selecting, ordering and wording records differently;
- change one resume without touching the others;
- edit a shared record knowing exactly which resumes it changes;
- be blocked from deleting a record that a saved resume still uses, and see which resumes use it;
- export JSON and PDF, with a warning when the PDF runs past one page.

## Positioning

The JSON Resume starting point (a hand-maintained `resume.json` per resume) and the jsonresume.org platform both treat each resume as an independent copy. Fixing a wording in one copy leaves the others stale, and nothing stops you deleting content another resume depends on. This product keeps references instead of copies. It computes the impact of a shared edit before saving it, and it restricts deletion of referenced records. EVALUATION.md E12 and SPEC §7.5 set out the comparison.

## Operating Context

- Runs locally on `127.0.0.1`: a Hono API on 5174 and a Vite/React UI (5173 in dev; `npm run demo` serves both on 5174). Data lives in SQLite (`node:sqlite`).
- Two views: **Library** (profile, education, entries, accomplishments, wording variants, skills) and **Resumes** (configuration builder, preview, export).
- Demos start from a synthetic seed in a clean, known state: `npm run demo:seed -- --reset`, or `--jake-style` for the fictional sample. The demo script in SPEC §10 is the main scenario the UI must carry: add records, compare two resumes, make a resume-only change, edit a shared variant and show the impact list, attempt a blocked delete, and export with the overflow warning.
- The demo is run live, not recorded.

## Capabilities and Constraints

- **Terminology (D15):** call it a "wording variant" in the UI and docs, never a "resume variant". A resume is a "configuration" built from the "library".
- **Shared and local scopes must look different** (SPEC §6). Before saving an edit to a rendered shared field, the UI shows the resumes that will change and asks for confirmation (FR-01). Unsaved resume changes are marked, and the UI never saves them silently (FR-02).
- Ordering uses up/down controls. Drag-and-drop and rich text are out of scope.
- **First run (FR-01a):** until the profile has a name, exports return `PROFILE_REQUIRED` and the UI shows a first-run profile form.
- **Out of scope for the MVP:** authentication, sync, multi-user, version history, AI-generated text, job matching, ATS scoring, automatic one-page fitting, multiple themes, import, tag filtering, duplicating a resume, concurrent-edit detection.
- **Printed resume theme:** our own Jake-style theme, fixed by owner decisions D23–D25 and the PDF goldens. It is **outside the scope of design work on this product**. Design work covers the app UI only: the library editor, resume builder, impact and conflict displays, and the preview and export chrome.
- The SPEC's decision table (D1–D25) is binding. Agents must not change a decision without owner approval.
- The app makes no model calls at runtime.

## Evidence on Hand

- Synthetic demo libraries from `npm run demo:seed`: the default (Security, Engineering, Overflow resumes) and `--jake-style` (General, Cybersecurity, Systems, Software Engineering, and Everything, which runs past one page).
- Synthetic test fixtures in `fixtures/` (see `fixtures/README.md`), with expected JSON and PDF text goldens.
- The repository holds synthetic data only. Personal databases (`.data/`), demo databases (`.demo/`) and exports (`out/`) are gitignored. Never put real personal resume content in screenshots, fixtures or copy.
- There are no users, testimonials or metrics, so none may be invented.

## Product Principles

1. **Make scope visible.** Every edit control should show whether it changes the shared library or only the active resume.
2. **Show consequences before acting.** Impact lists and blocked deletions name exactly which resumes are affected, before anything is saved.
3. **Demo-legible.** A viewer following the live demo should understand each state change from the screen alone.
4. **One source of truth.** The UI never suggests that a resume owns its own copy of library text.
5. **Nothing silent.** No silent saves, silently chosen defaults or dropped content.

## Accessibility & Inclusion

No formal standard is committed. Keep current practice: visible focus (`:focus-visible` outline), semantic HTML, labelled navigation and controls. Scope must never be signalled by colour alone; the existing design pairs colour with text labels.
