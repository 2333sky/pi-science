import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { EditRow } from "../../lib/workspace/inline-file-edit";
import { isTreeDescendant, treeRowKey, type FileTreePath } from "./file-tree-layout";

const DURATION = 240;
// Every animated item needs a fresh Virtuoso measurement during the transition.
export const MAX_ANIMATED_TREE_ROWS = 40;

interface Transition<T> {
  id: number;
  progress: number;
  target: 0 | 1;
  waitingForListing: boolean;
  snapshot: readonly T[];
}

export interface FileTreeRenderRow<T> {
  item: EditRow<T>;
  progress?: string;
  exiting?: boolean;
}

export function useFileTreeMotion<T extends FileTreePath>(root: RefObject<HTMLDivElement | null>, enabled: boolean, identity: object) {
  const transitions = useRef(new Map<string, Transition<T>>());
  const nextId = useRef(0);
  const frame = useRef(0);
  const previousTime = useRef(0);
  const [revision, setRevision] = useState(0);

  const tick = useCallback(function animate(now: number) {
    const elapsed = (now - previousTime.current) / DURATION;
    previousTime.current = now;
    let changed = false;
    for (const [path, transition] of transitions.current) {
      const { target, id } = transition;
      if (transition.progress === target && transition.waitingForListing) continue;
      transition.progress = target
        ? Math.min(1, transition.progress + elapsed)
        : Math.max(0, transition.progress - elapsed);
      root.current?.style.setProperty(`--tree-motion-${id}`, `${transition.progress}fr`);
      if (transition.progress === target && !transition.waitingForListing) {
        transitions.current.delete(path);
        root.current?.style.removeProperty(`--tree-motion-${id}`);
        changed = true;
      }
    }
    if (changed) setRevision((value) => value + 1);
    const moving = [...transitions.current.values()].some(({ progress, target }) => progress !== target);
    frame.current = moving ? requestAnimationFrame(animate) : 0;
  }, [root]);

  const clear = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    for (const { id } of transitions.current.values()) root.current?.style.removeProperty(`--tree-motion-${id}`);
    transitions.current.clear();
  }, [root]);

  useLayoutEffect(() => {
    // Invalidate projections when switching workspace, filtering, or disabling motion.
    setRevision((value) => value + 1);
    return clear;
  }, [clear, enabled, identity]);

  const reset = useCallback(() => {
    if (!transitions.current.size) return;
    clear();
    setRevision((value) => value + 1);
  }, [clear]);

  const stop = (path: string) => {
    const transition = transitions.current.get(path);
    if (!transition) return;
    transitions.current.delete(path);
    root.current?.style.removeProperty(`--tree-motion-${transition.id}`);
    setRevision((value) => value + 1);
  };

  const run = (path: string, target: 0 | 1, snapshot: readonly T[] = [], listingReady = false) => {
    const existing = transitions.current.get(path);
    if (!enabled || snapshot.length > MAX_ANIMATED_TREE_ROWS) {
      stop(path);
      return;
    }
    if (!target && !snapshot.length && !existing) return;
    for (const [child, { id }] of transitions.current) {
      if (!isTreeDescendant(child, path)) continue;
      transitions.current.delete(child);
      root.current?.style.removeProperty(`--tree-motion-${id}`);
    }
    // A reversed snapshot can reach full height while the request is still pending.
    // Keep it inert at that height and hand it over to the fresh listing in the same render.
    if (listingReady && existing?.progress === 1) {
      stop(path);
      return;
    }
    const transition = existing ?? { id: nextId.current++, progress: 1 - target, target, snapshot, waitingForListing: false };
    if (listingReady || (!target && snapshot.length)) transition.snapshot = snapshot;
    transition.target = target;
    transition.waitingForListing = target === 1 && !listingReady && transition.snapshot.length > 0;
    transitions.current.set(path, transition);
    root.current?.style.setProperty(`--tree-motion-${transition.id}`, `${transition.progress}fr`);
    setRevision((value) => value + 1);
    if (!frame.current) {
      previousTime.current = performance.now();
      frame.current = requestAnimationFrame(tick);
    }
  };

  return { enabled, revision, transitions, run, stop, reset };
}

export function projectFileTreeMotion<T extends FileTreePath>(
  rows: readonly EditRow<T>[], transitions: ReadonlyMap<string, Transition<T>>,
  bounds: ReadonlyMap<string, { start: number; end: number }>,
): FileTreeRenderRow<T>[] {
  if (!transitions.size) return rows.map((item) => ({ item }));
  const liveKeys = new Set(rows.flatMap((item) => item.kind === "entry" ? [treeRowKey(item.row)] : []));
  const animated = new Map(transitions);
  for (const item of rows) {
    if (item.kind !== "entry" || !animated.has(treeRowKey(item.row))) continue;
    const branch = bounds.get(item.row.path);
    if (branch && branch.end - branch.start - 1 > MAX_ANIMATED_TREE_ROWS) animated.delete(treeRowKey(item.row));
  }
  const result: FileTreeRenderRow<T>[] = [];
  for (const item of rows) {
    if (item.kind === "editor") {
      result.push({ item });
      continue;
    }
    const key = treeRowKey(item.row);
    let progress: string | undefined;
    for (const [path, transition] of animated) {
      if (isTreeDescendant(key, path)) {
        progress = `var(--tree-motion-${transition.id}, ${transition.target}fr)`;
        break;
      }
    }
    result.push({ item, progress });
    const own = animated.get(key);
    if (!own) continue;
    const nextProgress = `var(--tree-motion-${own.id}, ${own.target}fr)`;
    // During a fast reopen the old listing can grow back while the fresh
    // listing is pending. Live rows take over the same keys on arrival.
    for (const row of own.snapshot) {
      if (!liveKeys.has(treeRowKey(row))) result.push({ item: { kind: "entry", row }, progress: nextProgress, exiting: true });
    }
  }
  return result;
}
