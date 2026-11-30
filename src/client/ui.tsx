// Shared UI pieces: a modal prompt on the native <dialog> element (focus
// trapping and Escape come from the browser), inline error and affected-resume
// displays, form field helpers, and the two library flows SPEC FR-01/FR-03
// require: impact confirmation before a shared edit, and checked deletes.

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, messageOf, type Change, type ResumeSummary } from './api.ts';

// ---------------------------------------------------------------- prompt dialog

export interface Choice {
  value: string;
  label: string;
  primary?: boolean;
  /**
   * Irreversible: drawn in Stop Red, and Cancel takes the initial focus so
   * Enter never confirms it (critique 2026-11-29, P2; DESIGN.md Red Means Stop).
   */
  danger?: boolean;
}

/** Bumped on every library refresh; shared-record problems drop when it changes. */
export const LibraryVersion = createContext(0);

/** Announces a completed change to screen readers through App's live region (Codex rb-ux-audit, 4). */
export const Announce = createContext<(message: string) => void>(() => undefined);

/** Where open forms report unsaved input, so closing the tab can ask first (App). */
export const UnsavedForms = createContext<(form: symbol, unsaved: boolean) => void>(() => undefined);

/** Report this form's unsaved state while it is mounted (Codex rb-ux-audit, 2). */
export function useUnsavedGuard(unsaved: boolean) {
  const report = useContext(UnsavedForms);
  const form = useRef(Symbol('form')).current;
  useEffect(() => {
    report(form, unsaved);
    return () => report(form, false);
  }, [report, form, unsaved]);
}

interface PromptRequest {
  title: string;
  body: ReactNode;
  choices: Choice[];
  resolve: (value: string | null) => void;
}

type Prompt = (title: string, body: ReactNode, choices: Choice[]) => Promise<string | null>;
const PromptContext = createContext<Prompt>(async () => null);

/**
 * Prompts are queued: a second prompt waits for the first instead of
 * replacing it, so every caller's promise resolves (Codex Phase 4 review, 8).
 */
export function PromptProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<PromptRequest[]>([]);
  const request = queue[0] ?? null;
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (request && !d.open) {
      d.showModal();
      // showModal() focuses the first focusable control, which overrides
      // React's autoFocus; focus the intended one (Cancel for a danger choice).
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!request && d.open) d.close();
  }, [request]);

  const prompt = useCallback<Prompt>((title, body, choices) => new Promise((resolve) => setQueue((q) => [...q, { title, body, choices, resolve }])), []);

  const finish = (value: string | null) => {
    request?.resolve(value);
    setQueue((q) => q.slice(1));
  };

  return (
    <PromptContext.Provider value={prompt}>
      {children}
      <dialog ref={dialog} aria-labelledby="prompt-title" onCancel={(e) => (e.preventDefault(), finish(null))}>
        {request && (
          <form method="dialog" onSubmit={(e) => e.preventDefault()}>
            <h2 id="prompt-title">{request.title}</h2>
            <div className="prompt-body">{request.body}</div>
            <div className="actions">
              {request.choices.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className={c.danger ? 'destructive' : c.primary ? 'primary' : ''}
                  data-autofocus={c.primary && !request.choices.some((x) => x.danger) ? '' : undefined}
                  onClick={() => finish(c.value)}
                >
                  {c.label}
                </button>
              ))}
              <button type="button" data-autofocus={request.choices.some((x) => x.danger) ? '' : undefined} onClick={() => finish(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </dialog>
    </PromptContext.Provider>
  );
}

export const usePrompt = () => useContext(PromptContext);

// ---------------------------------------------------------------- displays

/** Hash route that opens one saved resume in the Resumes view (App strips it after use). */
const resumeHref = (id: string) => `#/resumes/${encodeURIComponent(id)}`;

/**
 * Resume names, with the ID only where two listed resumes share a name.
 * `linked` makes each name open that resume (not inside a modal prompt,
 * which must be answered first).
 */
function ResumeList({ resumes, linked = false }: { resumes: ResumeSummary[]; linked?: boolean }) {
  const shared = (r: ResumeSummary) => resumes.some((o) => o.id !== r.id && o.name === r.name);
  return (
    <ul className="affected">
      {resumes.map((r) => (
        <li key={r.id}>
          {linked ? <a href={resumeHref(r.id)}>{r.name}</a> : r.name}
          {shared(r) && <span className="muted"> ({r.id})</span>}
        </li>
      ))}
    </ul>
  );
}

export interface Problem {
  message: string;
  affectedResumes?: ResumeSummary[] | undefined;
}

export const problemOf = (error: unknown): Problem => ({
  message: messageOf(error),
  affectedResumes: error instanceof ApiError ? error.affectedResumes : undefined,
});

export function ProblemBox({ problem, onDismiss, onRetry }: { problem: Problem | null; onDismiss?: (() => void) | undefined; onRetry?: (() => void) | undefined }) {
  if (!problem) return null;
  const blocked = problem.affectedResumes && problem.affectedResumes.length > 0;
  return (
    <div className="problem" role="alert">
      <div className="problem-text">
        <p>{problem.message}</p>
        {blocked && (
          <>
            <p>Nothing was changed. These saved resumes still use it; open one, remove or replace it, save, then try again:</p>
            <ResumeList resumes={problem.affectedResumes!} linked />
          </>
        )}
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      )}
      {onDismiss && (
        <button type="button" className="quiet" onClick={onDismiss}>
          Dismiss
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- forms

/** Up/down controls for one item of an ordered list (FR-02: order by up/down, no drag-and-drop). */
export function MoveButtons({ label, index, count, onMove }: { label: string; index: number; count: number; onMove: (delta: -1 | 1) => void }) {
  return (
    <>
      <button type="button" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(-1)}>
        ↑
      </button>
      <button type="button" aria-label={`Move ${label} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
        ↓
      </button>
    </>
  );
}


/**
 * A labelled text control. The label alone names it; a hint is linked as its
 * description, so it is not read as part of the name. `wrap` is a single-line
 * value shown wrapped (a wording reads in full while it is edited): Enter
 * submits instead of adding a line break, and pasted line breaks become spaces.
 */
export function TextField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean | undefined;
  hint?: string | undefined;
  wide?: boolean | undefined;
  multiline?: boolean | undefined;
  wrap?: boolean | undefined;
  autoFocus?: boolean | undefined;
}) {
  const id = useId();
  const hintId = props.hint ? `${id}-hint` : undefined;
  const common = { id, value: props.value, required: props.required, autoFocus: props.autoFocus, 'aria-describedby': hintId };
  return (
    <div className={props.wide ? 'field wide' : 'field'}>
      <label htmlFor={id}>
        {props.label}
        {props.required ? ' *' : ''}
      </label>
      {props.multiline ? (
        <textarea rows={3} {...common} onChange={(e) => props.onChange(e.target.value)} />
      ) : props.wrap ? (
        <textarea
          rows={2}
          className="wrap"
          {...common}
          onChange={(e) => props.onChange(e.target.value.replace(/\r?\n/g, ' '))}
          onKeyDown={(e) => {
            // Not while an input method is composing: there Enter confirms characters (Codex rb-ux-audit, 7).
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
        />
      ) : (
        <input {...common} onChange={(e) => props.onChange(e.target.value)} />
      )}
      {props.hint && (
        <small id={hintId} className="muted">
          {props.hint}
        </small>
      )}
    </div>
  );
}

/**
 * Form values are strings; list fields (tags, keywords) hold one item per
 * line. Items are single-line by the server's rules, so this round-trips
 * exactly, including items that contain commas (Codex Phase 4 review, 7).
 */
export type FormValues = Record<string, string>;

export const toList = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

export function valuesOf(record: object, fields: string[], lists: string[] = []): FormValues {
  const r = record as Record<string, unknown>;
  return Object.fromEntries(fields.map((f) => [f, lists.includes(f) ? ((r[f] as string[] | undefined) ?? []).join('\n') : ((r[f] as string | undefined) ?? '')]));
}

/** A create body: present, non-empty values only. */
export function createBody(values: FormValues, lists: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    if (lists.includes(k)) out[k] = toList(v);
    else if (v.trim() !== '') out[k] = v.trim();
  }
  return out;
}

/**
 * A PATCH body: only changed keys; an emptied optional field becomes null
 * (SPEC §6: `null` clears an optional field). The server validates everything.
 */
export function patchBody(original: FormValues, edited: FormValues, lists: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(edited)) {
    if (lists.includes(k)) {
      const next = toList(v);
      if (JSON.stringify(next) !== JSON.stringify(toList(original[k] ?? ''))) out[k] = next;
    } else if (v.trim() !== (original[k] ?? '').trim()) {
      out[k] = v.trim() === '' ? null : v.trim();
    }
  }
  return out;
}

// ---------------------------------------------------------------- library flows

/**
 * FR-01: before saving an edit to a rendered shared field, show the resumes
 * whose export will change (impactOf via POST /api/impact) and ask, also when
 * the list is empty (Codex Phase 4 review, 4). Returns true when saved.
 */
export function useSharedSave() {
  const prompt = usePrompt();
  return useCallback(
    async (change: Change & { op: 'edit' }, label: string, save: () => Promise<unknown>): Promise<boolean> => {
      const { affectedResumes } = await api.impact(change);
      const n = affectedResumes.length;
      const ok = await prompt(
        'Change a shared record?',
        n > 0 ? (
          <>
            <p>
              Saving this edit to <strong>{label}</strong> changes the export of {n === 1 ? 'this saved resume' : `these ${n} saved resumes`} (its JSON, and the PDF wherever the field is printed):
            </p>
            <ResumeList resumes={affectedResumes} />
          </>
        ) : (
          <p>
            No saved resume’s export changes: none uses <strong>{label}</strong> in a way this edit affects. Resumes that select it later will use the new value.
          </p>
        ),
        [{ value: 'save', label: n > 0 ? `Save and update ${n === 1 ? '1 resume' : `${n} resumes`}` : 'Save', primary: true }],
      );
      if (ok !== 'save') return false;
      await save();
      return true;
    },
    [prompt],
  );
}

/**
 * FR-03: a referenced record cannot be deleted (409 RECORD_IN_USE lists the
 * resumes); an unreferenced one is deleted after confirmation. Returns true
 * when deleted; throws the ApiError (with affectedResumes) when blocked.
 */
const DELETE_NOUN: Record<Change['type'], string> = {
  profile: 'profile',
  variant: 'wording',
  accomplishment: 'accomplishment',
  experience: 'work entry',
  project: 'project',
  skill: 'skill',
};

/** What a delete removes, in words ("wording", "work entry"). */
export const deleteNoun = (type: Change['type']) => DELETE_NOUN[type];

export function useCheckedDelete() {
  const prompt = usePrompt();
  return useCallback(
    async (change: Change & { op: 'delete' }, label: string, extra: string, remove: () => Promise<unknown>): Promise<boolean> => {
      const impact = await api.impact(change);
      if (impact.blocked) throw new ApiError(409, 'RECORD_IN_USE', `“${label}” cannot be deleted.`, impact.affectedResumes);
      const noun = deleteNoun(change.type);
      const ok = await prompt('Delete permanently?', <p>Delete “{label}”? {extra} This cannot be undone.</p>, [{ value: 'delete', label: `Delete ${noun}`, danger: true }]);
      if (ok !== 'delete') return false;
      await remove(); // a 409 from a concurrent change still surfaces here
      return true;
    },
    [prompt],
  );
}
