import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { EditRow } from "../../lib/workspace/inline-file-edit";
import { isTreeDescendant, treeRowKey, type FileTreePath } from "./file-tree-layout";

const DURATION = 240;
// Every animated item needs a fresh Virtuoso measurement during the transition.
export const MAX_ANIMATED_TREE_ROWS = 40;

interface RowHeight {
  start: number;
  end: number;
}

const FULL_ROW: RowHeight = { start: 0, end: 1 };

interface SnapshotRow<T> {
  row: T;
  height: RowHeight;
}

interface Transition<T> {
  id: number;
  progress: number;
  target: 0 | 1;
  waitingForListing: boolean;
  snapshot: readonly SnapshotRow<T>[];
  heights: readonly RowHeight[];
  liveHeights?: Map<string, RowHeight>;
}

export interface FileTreeRenderRow<T> {
  item: EditRow<T>;
  progress?: string;
  motion?: { transition: Transition<T>; height: RowHeight };
  exiting?: boolean;
}

function motionProperty(id: number, index: number) {
  return `--tree-motion-${id}-${index}`;
}

function heightAt(progress: number, { start, end }: RowHeight) {
  return start + (end - start) * progress;
}

function writeProgress<T>(element: HTMLElement | null, transition: Transition<T>) {
  transition.heights.forEach((height, index) => {
    element?.style.setProperty(motionProperty(transition.id, index), `${heightAt(transition.progress, height)}fr`);
  });
}

function removeProgress<T>(element: HTMLElement | null, transition: Transition<T>) {
  transition.heights.forEach((_height, index) => element?.style.removeProperty(motionProperty(transition.id, index)));
}

function sameHeight(a: RowHeight, b: RowHeight) {
  return a.start === b.start && a.end === b.end;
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
    const needsHeightHandoff = listingReady && existing?.snapshot.some(({ height }) => !sameHeight(height, FULL_ROW));
    if (listingReady && existing?.progress === 1 && !needsHeightHandoff) {
      stop(path);
      return;
    }
    if (existing) removeProgress(root.current, existing);
    const transition: Transition<T> = existing ?? {
      id: nextId.current++, progress: 1 - target, target, snapshot, heights: [FULL_ROW], waitingForListing: false,
    };
    if (takeOver) transition.progress = 1;
    if (needsHeightHandoff) {
      // A reopened parent can bring back a partly expanded child. Grow matching
      // rows from their current fractions and finish closing removed rows.
      const progress = transition.progress;
      const liveHeights = new Map<string, RowHeight>();
      transition.snapshot = transition.snapshot.map(({ row, height }) => {
        const start = heightAt(progress, height);
        liveHeights.set(treeRowKey(row), { start, end: 1 });
        return { row, height: { start, end: 0 } };
      });
      transition.liveHeights = liveHeights;
      transition.progress = 0;
    } else if (listingReady || (!target && snapshot.length)) {
      transition.snapshot = snapshot;
      transition.liveHeights = undefined;
    }
    const heights = [FULL_ROW, ...transition.snapshot.map(({ height }) => height), ...(transition.liveHeights?.values() ?? [])];
    transition.heights = heights.filter((height, index) => heights.findIndex((other) => sameHeight(height, other)) === index);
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
    const takeOver = Boolean(existing?.liveHeights) || [...transitions.current.keys()].some((child) => isTreeDescendant(child, path));
    const snapshot = [];
    for (const { item, motion } of rows) {
      if (item.kind !== "entry" || !isTreeDescendant(treeRowKey(item.row), path)) continue;
      // Keep each row at its current fraction of its natural height when the
      // parent takes over. All rows then shrink together from that height.
      const height = motion && (takeOver || motion.transition !== existing)
        ? { start: 0, end: heightAt(motion.transition.progress, motion.height) }
        : motion?.height ?? FULL_ROW;
      snapshot.push({ row: item.row, height });
      if (snapshot.length > MAX_ANIMATED_TREE_ROWS) break;
    }
    run(path, 0, snapshot, false, takeOver);
  };

  return { enabled, revision, transitions, run, collapse, stop, reset };
}

function projectAnimatedRow<T>(
  item: EditRow<T>, transition: Transition<T>, height: RowHeight, exiting = false,
): FileTreeRenderRow<T> {
  const index = transition.heights.findIndex((candidate) => sameHeight(candidate, height));
  return {
    item,
    progress: `var(${motionProperty(transition.id, index)}, ${heightAt(transition.target, height)}fr)`,
    motion: { transition, height },
    exiting,
  };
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
  const exitsAfter = new Map<string, FileTreeRenderRow<T>[]>();
  const projectedExitKeys = new Set<string>();
  for (const [folderKey, transition] of animated) {
    if (!liveKeys.has(folderKey)) continue;
    let anchor = folderKey;
    for (const { row, height } of transition.snapshot) {
      const key = treeRowKey(row);
      if (liveKeys.has(key)) {
        anchor = key;
        continue;
      }
      if (projectedExitKeys.has(key)) continue;
      projectedExitKeys.add(key);
      // Keep exits after their nearest surviving predecessor. When the
      // listing arrives, children of a collapsed folder stay below its row.
      const exit = projectAnimatedRow({ kind: "entry", row }, transition, height, true);
      const anchored = exitsAfter.get(anchor);
      if (anchored) anchored.push(exit);
      else exitsAfter.set(anchor, [exit]);
    }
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
      ? projectAnimatedRow(item, ancestor, ancestor.liveHeights?.get(key) ?? FULL_ROW)
      : { item });
    const exits = exitsAfter.get(key);
    if (exits) result.push(...exits);
  }
  return result;
}
