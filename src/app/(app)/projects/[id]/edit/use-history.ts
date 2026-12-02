"use client";

import { useCallback, useRef, useState } from "react";

const LIMIT = 100;
/** Changes with the same key inside this window (e.g. dragging a slider) become one undo step. */
const MERGE_MS = 700;

/** State with undo/redo. `update(fn, key)` merges rapid changes that share a key into one step. */
export function useHistory<T>(initial: T) {
  const [state, setState] = useState({ past: [] as T[], present: initial, future: [] as T[] });
  const last = useRef<{ key: string | null; at: number }>({ key: null, at: 0 });

  const update = useCallback((fn: (current: T) => T, key: string | null = null) => {
    const now = Date.now();
    const merge = key !== null && last.current.key === key && now - last.current.at < MERGE_MS;
    last.current = { key, at: now };
    setState((h) => {
      const next = fn(h.present);
      if (next === h.present) return h;
      return merge
        ? { past: h.past, present: next, future: [] }
        : { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [] };
    });
  }, []);

  const undo = useCallback(() => {
    last.current = { key: null, at: 0 };
    setState((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h));
  }, []);

  const redo = useCallback(() => {
    last.current = { key: null, at: 0 };
    setState((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h));
  }, []);

  return { state: state.present, update, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}
