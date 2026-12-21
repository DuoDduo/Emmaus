"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** How long people have to change their mind before a removal really happens. */
export const UNDO_MS = 6000;

interface Toast {
  id: string;
  message: string;
  onUndo: () => void;
}

interface ToastApi {
  show: (toast: Toast) => void;
  dismiss: (id: string) => void;
}

const UndoContext = createContext<ToastApi | null>(null);

const BAR =
  "pointer-events-auto flex items-center gap-4 rounded-card bg-text px-4 py-3 " +
  "text-small text-bg shadow-[var(--shadow-overlay)]";

/** Mount once near the root: shows the "Removed · Undo" bar for useUndoableRemove(). */
export function UndoProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [api] = useState<ToastApi>(() => ({
    show: (next) => setToast(next),
    dismiss: (id) => setToast((current) => (current?.id === id ? null : current)),
  }));

  return (
    <UndoContext.Provider value={api}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-4"
      >
        {toast && (
          <div className={BAR}>
            <span>{toast.message}</span>
            <button
              type="button"
              className="font-semibold text-accent underline-offset-4 hover:underline"
              onClick={() => {
                toast.onUndo();
                setToast(null);
              }}
            >
              Undo
            </button>
          </div>
        )}
      </div>
    </UndoContext.Provider>
  );
}

type Commit = (restore: () => void) => void;

/**
 * Removing with a way back: the item disappears at once, an "Undo" bar shows for a
 * few seconds, and only then is it really removed. Leaving the page removes it
 * straight away. `commit` gets a `restore` to call if the removal fails.
 *
 *   const { hidden, remove } = useUndoableRemove();
 *   remove(note.id, "Note removed", (restore) => del.mutate(note.id, { onError: restore }));
 *   notes.filter((n) => !hidden.has(n.id))
 */
export function useUndoableRemove() {
  const toast = useContext(UndoContext);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const pending = useRef(new Map<string, { timer: number; commit: Commit }>());

  const unhide = useCallback((id: string) => {
    setHidden((all) => {
      const next = new Set(all);
      next.delete(id);
      return next;
    });
  }, []);

  useEffect(() => {
    const waiting = pending.current;
    const flush = () => {
      waiting.forEach(({ timer, commit }, id) => {
        window.clearTimeout(timer);
        commit(() => unhide(id));
      });
      waiting.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush(); // leaving the screen: do what was asked
    };
  }, [unhide]);

  function remove(id: string, message: string, commit: Commit) {
    if (pending.current.has(id)) return;
    setHidden((all) => new Set(all).add(id));
    const timer = window.setTimeout(() => {
      pending.current.delete(id);
      toast?.dismiss(id);
      commit(() => unhide(id));
    }, UNDO_MS);
    pending.current.set(id, { timer, commit });
    toast?.show({
      id,
      message,
      onUndo: () => {
        window.clearTimeout(timer);
        pending.current.delete(id);
        unhide(id);
      },
    });
  }

  return { hidden, remove };
}
