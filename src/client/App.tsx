// App shell: two views (SPEC §6), chosen by the URL hash so the browser's back
// button works without a router. Both views stay mounted, so an unsaved resume
// draft survives a visit to the library.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, libraryLoader, type LibraryData } from './api.ts';
import { LibraryView } from './LibraryView.tsx';
import { ResumesView } from './ResumesView.tsx';
import { Announce, LibraryVersion, ProblemBox, problemOf, PromptProvider, UnsavedForms, type Problem } from './ui.tsx';

type View = 'library' | 'resumes';
const viewFromHash = (): View => (location.hash === '#/resumes' || location.hash.startsWith('#/resumes/') ? 'resumes' : 'library');
/** `#/resumes/<id>` asks the Resumes view to open one resume (links in blocked-delete problems). */
const requestFromHash = (): string | null => {
  if (!location.hash.startsWith('#/resumes/')) return null;
  try {
    return decodeURIComponent(location.hash.slice('#/resumes/'.length)) || null;
  } catch {
    return null; // a malformed escape (#/resumes/%) is not a resume; never crash the render
  }
};

export function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const [requested, setRequested] = useState<string | null>(requestFromHash);
  // The open request is consumed once: the address goes back to plain #/resumes
  // (replaceState fires no hashchange), so reloading does not reopen it.
  const requestHandled = useCallback(() => {
    setRequested(null);
    if (location.hash.startsWith('#/resumes/')) history.replaceState(null, '', '#/resumes');
  }, []);
  const [library, setLibrary] = useState<LibraryData | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [dirty, setDirty] = useState(false);
  // Bumped on every library refresh, so views can drop output that predates a shared edit.
  const [version, setVersion] = useState(0);
  // A reload failed, perhaps right after a committed write, so the library on
  // screen may be out of date: editing pauses until a reload succeeds (Codex
  // rb-deep-audit, 2). Otherwise an old value could be edited, or resubmitted
  // as "no change", against newer server state.
  const [stale, setStale] = useState(false);

  const refresh = useMemo(
    () =>
      libraryLoader(api.library, {
        data: (data) => {
          setLibrary(data);
          setVersion((v) => v + 1);
          setStale(false);
          setProblem(null);
        },
        error: (error) => {
          // A save may have succeeded before this reload failed. Advance the
          // version anyway, so a preview or export result from before the save
          // is dropped, and offer Retry (Codex audit rb-cleanup-audit, 3).
          setVersion((v) => v + 1);
          setStale(true);
          const p = problemOf(error);
          setProblem({ ...p, message: `Could not load the library: ${p.message} Editing is paused until it reloads, because what is on screen may be out of date.` });
        },
        starting: () => setProblem({ message: 'The local API server is starting…' }),
      }),
    [],
  );

  useEffect(() => {
    void refresh();
    const onHash = () => {
      setView(viewFromHash());
      setRequested(requestFromHash());
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [refresh]);

  // Library forms with unsaved input (a new record, an edit, the profile).
  const [unsavedForms, setUnsavedForms] = useState<ReadonlySet<symbol>>(new Set());
  const reportForm = useCallback((form: symbol, unsaved: boolean) => {
    setUnsavedForms((forms) => {
      if (forms.has(form) === unsaved) return forms;
      const next = new Set(forms);
      if (unsaved) next.add(form);
      else next.delete(form);
      return next;
    });
  }, []);
  const anyUnsaved = dirty || unsavedForms.size > 0;
  // One persistent live region for completed changes; a repeated message gets
  // a trailing space so it is announced again.
  const [announcement, setAnnouncement] = useState('');
  const announce = useCallback((message: string) => setAnnouncement((prev) => (prev === message ? `${message}\u00a0` : message)), []);

  // Closing or reloading the tab with an unsaved resume or library form asks first.
  useEffect(() => {
    if (!anyUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [anyUnsaved]);

  return (
    <PromptProvider>
      <LibraryVersion.Provider value={version}>
      <UnsavedForms.Provider value={reportForm}>
      <Announce.Provider value={announce}>
      <header className="top">
        <h1>Resume Builder</h1>
        <nav aria-label="Main">
          <a href="#/library" aria-current={view === 'library' ? 'page' : undefined}>
            Library
          </a>
          <a href="#/resumes" aria-current={view === 'resumes' ? 'page' : undefined}>
            Resumes{dirty ? ' (unsaved)' : ''}
          </a>
        </nav>
      </header>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
      <main>
        {/* Retry reloads. No Dismiss while the library is missing ("Loading…" forever) or stale (it is the only warning). */}
        <ProblemBox problem={problem} onRetry={() => void refresh()} onDismiss={library && !stale ? () => setProblem(null) : undefined} />
        {!library ? (
          !problem && <p>Loading…</p>
        ) : (
          <div className="views" inert={stale}>
            <div hidden={view !== 'library'}>
              <LibraryView library={library} refresh={refresh} />
            </div>
            <div hidden={view !== 'resumes'}>
              <ResumesView
                library={library}
                libraryVersion={version}
                active={view === 'resumes'}
                refresh={refresh}
                onDirtyChange={setDirty}
                requested={requested}
                onRequestHandled={requestHandled}
              />
            </div>
          </div>
        )}
      </main>
      </Announce.Provider>
      </UnsavedForms.Provider>
      </LibraryVersion.Provider>
    </PromptProvider>
  );
}
