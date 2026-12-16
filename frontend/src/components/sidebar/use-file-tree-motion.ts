import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { EditRow } from "../../lib/workspace/inline-file-edit";
import { isTreeDescendant, treeRowKey, type FileTreePath } from "./file-tree-layout";

const DURATION = 240;
// Every animated item needs a fresh Virtuoso measurement during the transition.
export const MAX_ANIMATED_TREE_ROWS = 40;

interface SnapshotRow<T> {
  row: T;
  scale: number;
}

interface Transition<T> {
  id: number;
  progress: number;
  target: 0 | 1;
  waitingForListing: boolean;
  snapshot: readonly SnapshotRow<T>[];
  scales: readonly number[];
}

export interface FileTreeRenderRow<T> {
  item: EditRow<T>;
  progress?: string;
  motion?: { transition: Transition<T>; scale: number };
  exiting?: boolean;
}

function motionProperty(id: number, scaleIndex: number) {
  return `--tree-motion-${id}-${scaleIndex}`;
}

function writeProgress<T>(element: HTMLElement | null, transition: Transition<T>) {
  transition.scales.forEach((scale, index) => {
    element?.style.setProperty(motionProperty(transition.id, index), `${transition.progress * scale}fr`);
  });
}

function removeProgress<T>(element: HTMLElement | null, transition: Transition<T>) {
  transition.scales.forEach((_scale, index) => element?.style.removeProperty(motionProperty(transition.id, index)));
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
      const { target } = transition;
      if (transition.progress === target && transition.waitingForListing) continue;
      transition.progress = target
        ? Math.min(1, transition.progress + elapsed)
        : Math.max(0, transition.progress - elapsed);
      writeProgress(root.current, transition);
      if (transition.progress === target && !transition.waitingForListing) {
        transitions.current.delete(path);
        removeProgress(root.current, transition);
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
    for (const transition of transitions.current.values()) removeProgress(root.current, transition);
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
    removeProgress(root.current, transition);
    setRevision((value) => value + 1);
  };

  const run = (path: string, target: 0 | 1, snapshot: readonly SnapshotRow<T>[] = [], listingReady = false, takeOver = false) => {
    const existing = transitions.current.get(path);
    if (!enabled) return;
    for (const [child, transition] of transitions.current) {
      if (!isTreeDescendant(child, path)) continue;
      transitions.current.delete(child);
      removeProgress(root.current, transition);
    }
    if (snapshot.length > MAX_ANIMATED_TREE_ROWS) {
      stop(path);
      setRevision((value) => value + 1);
      return;
    }
    if (!target && !snapshot.length && !existing) return;
    // A reversed snapshot can reach full height while the request is still pending.
    // Keep it inert at that height and hand it over to the fresh listing in the same render.
    if (listingReady && existing?.progress === 1) {
      stop(path);
      return;
    }
    if (existing) removeProgress(root.current, existing);
    const transition = existing ?? {
      id: nextId.current++, progress: 1 - target, target, snapshot, scales: [1], waitingForListing: false,
    };
    if (takeOver) transition.progress = 1;
    if (listingReady || (!target && snapshot.length)) {
      transition.snapshot = snapshot;
      transition.scales = [...new Set([1, ...snapshot.map(({ scale }) => scale)])];
    }
    transition.target = target;
    transition.waitingForListing = target === 1 && !listingReady && transition.snapshot.length > 0;
    transitions.current.set(path, transition);
    writeProgress(root.current, transition);
    setRevision((value) => value + 1);
    if (!frame.current) {
      previousTime.current = performance.now();
      frame.current = requestAnimationFrame(tick);
    }
  };

  const collapse = (path: string, rows: readonly FileTreeRenderRow<T>[]) => {
    const existing = transitions.current.get(path);
    const takeOver = [...transitions.current.keys()].some((child) => isTreeDescendant(child, path));
    const snapshot = [];
    for (const { item, motion } of rows) {
      if (item.kind !== "entry" || !isTreeDescendant(treeRowKey(item.row), path)) continue;
      // Keep each row at its current fraction of its natural height when the
      // parent takes over. All rows then shrink together from that height.
      let scale = motion?.scale ?? 1;
      if (motion && (takeOver || motion.transition !== existing)) scale *= motion.transition.progress;
      snapshot.push({ row: item.row, scale });
      if (snapshot.length > MAX_ANIMATED_TREE_ROWS) break;
    }
    run(path, 0, snapshot, false, takeOver);
  };

  return { enabled, revision, transitions, run, collapse, stop, reset };
}

function progressStyle<T>(transition: Transition<T>, scale: number) {
  return `var(${motionProperty(transition.id, transition.scales.indexOf(scale))}, ${transition.target * scale}fr)`;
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
    let ancestor: Transition<T> | undefined;
    for (const [path, transition] of animated) {
      if (!isTreeDescendant(key, path)) continue;
      ancestor = transition;
      break;
    }
    result.push(ancestor
      ? { item, progress: progressStyle(ancestor, 1), motion: { transition: ancestor, scale: 1 } }
      : { item });
    const own = animated.get(key);
    if (!own) continue;
    // During a fast reopen the old listing can grow back while the fresh
    // listing is pending. Live rows take over the same keys on arrival.
    for (const { row, scale } of own.snapshot) {
      if (!liveKeys.has(treeRowKey(row))) {
        result.push({ item: { kind: "entry", row }, progress: progressStyle(own, scale), motion: { transition: own, scale }, exiting: true });
      }
    }
  }
  return result;
}
