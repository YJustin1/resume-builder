---
name: Reusable Resume Builder
description: One library of resume building blocks, arranged into many role-specific resumes.
colors:
  resume-blue: "#1f5fbf"
  resume-blue-tint: "#e8f0fc"
  library-amber: "#8a5a00"
  library-amber-tint: "#fff4dc"
  stop-red: "#b3261e"
  stop-red-tint: "#fdecea"
  caution-tint: "#fff1c2"
  workbench-grey: "#f7f7f5"
  block-white: "#ffffff"
  seam-grey: "#d9d9d6"
  ink-black: "#1d1d1f"
  note-grey: "#5f6368"
  label-stone: "#eceae4"
  scrim: "rgb(0 0 0 / 35%)"
typography:
  headline:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  title-sm:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.5
  chip:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.8rem"
    fontWeight: 400
  tag:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  tag: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  pill: "999px"
spacing:
  xs: "0.3rem"
  sm: "0.5rem"
  md: "0.75rem"
  lg: "1.25rem"
  xl: "1.5rem"
components:
  button-default:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.3rem 0.7rem"
  button-primary:
    backgroundColor: "{colors.resume-blue}"
    textColor: "{colors.block-white}"
    rounded: "{rounded.sm}"
    padding: "0.3rem 0.7rem"
  button-destructive:
    backgroundColor: "{colors.stop-red}"
    textColor: "{colors.block-white}"
    rounded: "{rounded.sm}"
    padding: "0.3rem 0.7rem"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.note-grey}"
    rounded: "{rounded.sm}"
    padding: "0.3rem 0.7rem"
  button-danger:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.stop-red}"
    rounded: "{rounded.sm}"
    padding: "0.3rem 0.7rem"
  input:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.35rem 0.5rem"
  input-needs-choice:
    backgroundColor: "{colors.stop-red-tint}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.35rem 0.5rem"
  card:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.md}"
    padding: "0.75rem 1rem"
  scope-banner-shared:
    backgroundColor: "{colors.library-amber-tint}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.6rem 0.9rem"
  scope-banner-local:
    backgroundColor: "{colors.resume-blue-tint}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.6rem 0.9rem"
  nav-link:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.35rem 0.8rem"
  nav-link-active:
    backgroundColor: "{colors.resume-blue-tint}"
    textColor: "{colors.resume-blue}"
    rounded: "{rounded.sm}"
    padding: "0.35rem 0.8rem"
  usage-chip:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.note-grey}"
    typography: "{typography.chip}"
    rounded: "{rounded.pill}"
    padding: "0.05rem 0.45rem"
  usage-chip-used:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.library-amber}"
    typography: "{typography.chip}"
    rounded: "{rounded.pill}"
    padding: "0.05rem 0.45rem"
  tag:
    backgroundColor: "{colors.label-stone}"
    textColor: "{colors.note-grey}"
    typography: "{typography.tag}"
    rounded: "{rounded.tag}"
    padding: "0.05rem 0.4rem"
  problem-box:
    backgroundColor: "{colors.stop-red-tint}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.8rem"
  warning-box:
    backgroundColor: "{colors.caution-tint}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.4rem 0.8rem"
  note-box:
    backgroundColor: "{colors.resume-blue-tint}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.sm}"
    padding: "0.4rem 0.8rem"
  dialog:
    backgroundColor: "{colors.block-white}"
    textColor: "{colors.ink-black}"
    rounded: "{rounded.lg}"
    padding: "1.2rem 1.4rem"
    width: "34rem"
---

# Design System: Reusable Resume Builder

Scope: the app UI only (library editor, resume builder, impact and conflict dialogs, preview and export chrome). The printed resume theme in `src/render/theme/` is governed by SPEC D23–D25 and its PDF goldens, not by this file. Token values live in `:root` custom properties in `src/client/styles.css`; the root font size is 15px, so `1rem` is 15px throughout.

## Overview

**Creative North Star: "The Building Blocks"**

The product's founding idea is to treat a resume "like a set of building blocks, and to swap one block for another." The interface makes that literal in structure. Each experience, accomplishment, wording variant and skill is a discrete block with a visible edge and a label saying what it is. A resume is an arrangement of blocks it references, never a copy of them. The library is where blocks are made and corrected. The resume builder is where they are picked, ordered and swapped.

The mood is calm, orderly and trustworthy. Surfaces are flat and quiet, controls stay low-key until needed, and colour is reserved for meaning, not decoration. A viewer of the live demo should be able to tell which blocks are shared, which choices belong to one resume, and what a change will reach from the screen alone. The metaphor is structural, never pictorial: no toy-brick imagery, studs, isometric stacks or bright primary colours.

**Key Characteristics:**
- Discrete, edged, labelled blocks (cards) on a quiet workbench-grey page.
- Two meaningful colours: Library Amber for the shared library, Resume Blue for this resume and for the primary action.
- Flat surfaces; only a blocking dialog lifts off the page.
- Controls quiet at rest; the content leads.
- System UI type, small and steady, no display face.

## Colors

A near-neutral workbench, two scope inks with matching tints, and one red reserved for stops.

### Primary
- **Resume Blue** (`--local` and `--accent`): everything that belongs to the resume being edited (the "This resume only" banner, the left rule on resume cards, the selected resume in the list, the active nav link), and the fill of each step's primary action button.
- **Resume Blue Tint** (`--local-bg`): background of the local scope banner, the active nav link, the selected resume and informational notes.

### Secondary
- **Library Amber** (`--shared`): the shared library (the "Shared library" banner rule, the left rule on library cards, the border and text of a "Used by N resumes" chip, the border of a warning).
- **Library Amber Tint** (`--shared-bg`): background of the shared scope banner.

### Tertiary
- **Stop Red** (`--danger`): things that stop you: error and blocked-delete boxes, delete and remove buttons, a wording choice still to make, and the unsaved-changes marker.
- **Stop Red Tint** (`--danger-bg`): background of problem boxes and of a select that still needs a choice.
- **Caution Tint** (`--warn-bg`): background of warnings that don't block, such as the page-count warning.

### Neutral
- **Workbench Grey** (`--bg`): the page behind the blocks.
- **Block White** (`--panel`): cards, inputs, buttons, the header bar, the dialog and the preview frame.
- **Seam Grey** (`--line`): every 1px border and divider, the edge of each block.
- **Ink Black** (`--text`): body and heading text.
- **Note Grey** (`--muted`): secondary text, facts, hints, unused chips, the hover border on buttons.
- **Label Stone** (hard-coded in `.tag`): background of tags and the internal "Fact" label.
- **Scrim** (`dialog::backdrop`): the 35% black wash behind the modal dialog.

### Named Rules
**The Two-Ink Rule.** Library Amber means the shared library; Resume Blue means this resume, and also marks the primary action of each step. No third accent colour is introduced. A scope colour never appears without its text label ("Shared library", "This resume only", "Used by 2 resumes"), so scope can be read without colour.

**The Red Means Stop Rule.** Stop Red is used only for errors, blocked actions, destructive controls, missing required choices and unsaved work. It is never decorative and never a second accent. The confirming button of an irreversible dialog ("Delete wording", "Delete resume") is Stop Red, never Resume Blue, and Cancel holds the focus so Enter cannot confirm it.

## Typography

**Body Font:** system-ui (with -apple-system, 'Segoe UI', sans-serif)

**Character:** One native sans at modest sizes. Hierarchy comes from weight and a narrow size step, so the interface reads like a well-kept form rather than a page with headlines.

### Hierarchy
- **Headline** (700, 1.125rem, 1.25, no wrap): the app name in the header bar. It is chrome, so it sits one step below the section titles.
- **Title** (700, 1.25rem, 1.25): section headings within a view (Profile, Work entries, Skills), a clear 1.25x step above body, with more space above (1.6em) than below (0.5em).
- **Title Small** (700, 1.05rem, 1.25): card and record headings, set in a row with their date, usage chip and controls.
- **Body** (400, 15px, 1.5): all running text, wording variants, banners and dialogs.
- **Label** (400, 0.9rem): form field labels and facts.
- **Chip** (400, 0.8rem): usage chips ("Used by 2 resumes", "Unused").
- **Tag** (400, 0.75rem): tags and the "Fact" label.

### Named Rules
**The No Display Face Rule.** The UI has no display or decorative font and no size above 1.25rem. Headings balance their lines (`text-wrap: balance`) and paragraphs avoid one-word last lines (`text-wrap: pretty`). The only serif in the product is the printed resume, which is a separate system.

## Layout

A single centred column, 1100px maximum, with 1.25rem side gutters and a generous 4rem bottom margin. A full-width white header bar holds the app name and the two-view nav (Library, Resumes), separated from the page by one Seam Grey rule.

The Resumes view is a two-column grid: a 240px resume list on the left and the editor on the right, 1.5rem apart. Below 760px it collapses to one column. Forms use an auto-filling grid of fields at least 210px wide, with wide fields (multi-line text) spanning the row. The HTML preview is a full-width bordered frame, 900px tall. Above 760px the resume editor's head (name, Save, Discard, Delete) is sticky, so Save stays in view on a long resume; it scrolls normally on narrow screens. Each bullet is a two-column row: the wording, fact and wording select on the left, its move and remove controls on the right (stacked below 760px).

Spacing steps are small and steady: 0.3rem between inline controls, 0.5rem for action rows, 0.6–0.75rem between and inside cards, 1.5rem between sections. Density is moderate: enough blocks on screen to compare arrangements without crowding.

## Elevation & Depth

The system is flat. Blocks are separated from the page by Block White against Workbench Grey and by a 1px Seam Grey edge, never by shadow. The single exception is the modal dialog (`0 10px 40px rgb(0 0 0 / 25%)` over the Scrim), which lifts off the page because it must be answered before anything else happens.

### Shadow Vocabulary
- **Modal lift** (`box-shadow: 0 10px 40px rgb(0 0 0 / 25%)`): the confirmation dialog only (shared-edit impact, delete, save-or-discard).

### Named Rules
**The Lift Means Stop Rule.** A shadow means "answer this first". Cards, banners, menus and buttons stay flat; only a blocking dialog casts a shadow.

## Shapes

Gently rounded rectangles with clear edges. Radii step by size: 4px for tags, 6px for buttons, inputs, nav links and message boxes, 8px for cards, fieldsets and the preview frame, 10px for the dialog, and full pills for usage chips. Every block carries a visible 1px border.

Scope is drawn as a thick left rule: 4px on cards (amber in the library, blue in the resume builder) and 5px on scope banners. Dashed borders mark something not yet made: the "add" buttons and the repeatable education block.

### Named Rules
**The Edge Rule.** Every block has a visible edge, and every card has a scope rule on its left. A borderless floating block doesn't belong in this system.

**The Dashed Means New Rule.** A dashed border means "create a block here". Existing blocks are always solid.

## Components

### Buttons
Quiet until needed.
- **Shape:** gently rounded (6px), 1px Seam Grey border, Block White fill, body type.
- **Primary:** Resume Blue fill and border, white text. One per step: the save action of a form, or the confirming choice in a dialog that can be undone or redone.
- **Destructive confirm:** Stop Red fill and border, white text, for the confirming choice of an irreversible dialog. Its label names what is lost ("Delete wording"), and Cancel takes the initial focus.
- **Hover / Focus:** hover darkens the border to Note Grey; nothing else moves. Focus shows a 3px Resume Blue outline offset 2px (`:focus-visible`) on every control.
- **Danger:** Block White fill with Stop Red text, for delete and remove.
- **Quiet:** no border or fill, Note Grey text; a Seam Grey border and Ink Black text on hover. For secondary actions inside a box, such as Dismiss, and for the jump pair in the resume editor: "Preview and export" in the editor head scrolls to the output section and focuses its heading, and "Back to editing" there returns focus to the resume name.
- **Record actions (Library):** Edit and Delete on every library row are quiet buttons, pushed to the row's right edge so they line up down a card. They stay visible (touch has no hover), and Delete turns Stop Red only on hover or focus. An open Edit keeps its Seam Grey border and reads "Cancel edit", so closing a changed form is an explicit discard.
- **Disclosure:** a quiet button in Ink Black, weight 600, with a Seam Grey underline, that shows or hides a long list ("Show 48 accomplishments").
- **Add:** a default button with a dashed border.
- **Disabled:** 50% opacity, not-allowed cursor.

### Chips and Tags
- **Usage chip:** a pill with a 1px border in chip type that wraps inside itself when long. Unused: Seam Grey border, Note Grey text, "Unused". In use: Library Amber border and text, naming the resumes ("Used by Engineering, Security").
- **Tag:** Label Stone fill, Note Grey text, 4px corners. Tags and facts are internal metadata and are never exported.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** Block White on Workbench Grey.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px Seam Grey, plus a 4px left rule in the view's scope colour.
- **Internal Padding:** 0.75rem by 1rem. Nested records (accomplishments, bullets) are separated by a Seam Grey top border, not by nested cards.
- **Collapsing:** an entry with more than 8 accomplishments starts collapsed behind a disclosure, so one large entry cannot bury the rest of the Library.

### Library Rows
- **Order of emphasis:** the printed wording leads in Ink Black at body size; the internal Fact above it is a quiet label (Note Grey, 0.9rem, with the "Fact" tag).
- **Usage chip names the resumes:** "Used by Engineering, Security", past three names "Used by A, B +2" with the full list in its title.
- **Profile:** a one-line summary (name, contact, education) with an Edit profile button; the full form opens only when edited.

### Inputs / Fields
- **Style:** 1px Seam Grey border, white fill, 6px corners, body type. The label sits above in label type and alone names the field; an optional Note Grey hint below is linked as its description. A wording is edited in a two-row textarea that wraps long bullets but stays one line of text: Enter submits (except while an input method is composing), and pasted line breaks become spaces.
- **Focus:** the shared 3px Resume Blue focus outline.
- **Needs a choice:** a select whose wording variant is unchosen or stale turns Stop Red on Stop Red Tint until a choice is made.

### Navigation
Two text links in the header bar, 6px corners. The active view has a Resume Blue Tint fill, Resume Blue text and weight 600, and carries `aria-current="page"`. The Resumes link appends "(unsaved)" while the active resume has unsaved changes.

### Scope Banner (signature)
The first element in each view says what editing there affects: a tinted box with a thick left rule and a bold label. Library: "**Shared library** — edits change every resume that uses the record…" in Library Amber. Resumes: "**This resume only** — selections, order and wording choices here change only the resume you are editing…" in Resume Blue.

### Impact Dialog (signature)
The native modal dialog, at most 34rem wide, 10px corners, the system's only shadow. It asks before a shared edit and names exactly which saved resumes will change. The confirming button says what will happen ("Save and update 2 resumes"); Cancel is always present.

### Message Boxes
- **Problem:** Stop Red Tint with a 1px Stop Red border, `role="alert"`, with a quiet Dismiss button. When a delete is blocked it says nothing was changed and lists the resumes that still use the record as links that open each one. Resume IDs appear only when two listed names collide. A blocked-delete problem clears whenever the library changes, so it never contradicts a usage chip. When a library reload fails, the problem offers Retry and no Dismiss, and both views dim to 50% and stop taking input until a reload succeeds, because what they show may be out of date.
- **Warning:** Caution Tint with a 1px Seam Grey border, for warnings that don't block. Not amber: it appears in the Resumes view, where Library Amber would claim shared scope.
- **Note:** Resume Blue Tint without a border, for guidance such as "Save your changes before previewing or exporting." If a change cancels a preview or PDF in progress, the note says so first.
- **Announcements:** a visually hidden status region confirms changes that move focus away from what changed ("Added skill.", "Deleted wording."). Opening a form focuses its first field; closing it returns focus to the button that opened it; after a delete, focus moves to the nearest Add button.
- **Leaving with unsaved work:** the browser's leave prompt guards unsaved resume changes and any library form with unsaved text.

## Do's and Don'ts

### Do:
- **Do** give every record its own edged block (1px Seam Grey border, 8px corners) with a 4px scope rule on the left.
- **Do** pair every scope colour with its text label: "Shared library", "This resume only", "Used by N resumes".
- **Do** keep exactly one filled Resume Blue button per step; every other control is a bordered or quiet button.
- **Do** name resumes wherever a record's reach is shown; a bare count makes the viewer take sharing on trust.
- **Do** name the affected resumes in any dialog or box that reports a shared edit or a blocked delete.
- **Do** keep the 3px Resume Blue `:focus-visible` outline on every interactive element.

### Don't:
- **Don't** add a third accent colour, or use Library Amber or Resume Blue for decoration.
- **Don't** use Stop Red for anything but errors, blocked or destructive actions, missing choices and unsaved work.
- **Don't** put shadows on cards, banners or buttons; a shadow is reserved for the modal dialog.
- **Don't** draw the Building Blocks metaphor literally: no brick imagery, studs, isometric stacks or bright primaries.
- **Don't** introduce a display font or a size above 1.25rem in the app UI.
- **Don't** apply this file to the printed resume theme; it follows SPEC D23–D25.
