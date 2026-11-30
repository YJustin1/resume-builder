// App shell: two views (SPEC §6), chosen by the URL hash so the browser's back
// button works without a router. Both views stay mounted, so an unsaved resume
// draft survives a visit to the library.

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, newestOnly, type LibraryData } from './api.ts';
import { LibraryView } from './LibraryView.tsx';
import { ResumesView } from './ResumesView.tsx';
import { LibraryVersion, ProblemBox, problemOf, PromptProvider, type Problem } from './ui.tsx';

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

  const beginLoad = useRef(newestOnly()).current;
  const refresh = useCallback(async () => {
    const isCurrent = beginLoad();
    // `npm run dev` answers 503 API_STARTING until the API is up: keep trying
    // for a while instead of leaving an opened page stuck (review round 3, 13).
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await api.library();
        if (!isCurrent()) return; // a newer reload started; its response wins
        setLibrary(data);
        setVersion((v) => v + 1);
        setProblem(null);
        return;
      } catch (error) {
        if (!isCurrent()) return;
        if (error instanceof ApiError && error.code === 'API_STARTING' && attempt < 60) {
          setProblem({ message: 'The local API server is starting…' });
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }
        // A save may have succeeded before this reload failed: say the library
        // could not be reloaded, and offer Retry (Codex audit rb-cleanup-audit, 3).
        const p = problemOf(error);
        setProblem({ ...p, message: `Could not load the library: ${p.message}` });
        return;
      }
    }
  }, [beginLoad]);

  useEffect(() => {
    void refresh();
    const onHash = () => {
      setView(viewFromHash());
      setRequested(requestFromHash());
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, [refresh]);

  // Closing or reloading the tab with an unsaved resume asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  return (
    <PromptProvider>
      <LibraryVersion.Provider value={version}>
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
      <main>
        {/* Retry reloads; Dismiss only when a loaded library is still on screen (otherwise it would leave "Loading…" forever). */}
        <ProblemBox problem={problem} onRetry={() => void refresh()} onDismiss={library ? () => setProblem(null) : undefined} />
        {!library ? (
          !problem && <p>Loading…</p>
        ) : (
          <>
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
          </>
        )}
      </main>
      </LibraryVersion.Provider>
    </PromptProvider>
  );
}
