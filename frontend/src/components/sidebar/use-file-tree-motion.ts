import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { EditRow } from "../../lib/workspace/inline-file-edit";
import { isTreeDescendant, logicalRowKey, treeRowKey, type FileTreePath } from "./file-tree-layout";

const DURATION = 240;
// Every animated item needs a fresh Virtuoso measurement during the transition.
export const MAX_ANIMATED_TREE_ROWS = 40;

interface RowHeight {
  start: number;
  end: number;
}

const FULL_ROW: RowHeight = { start: 0, end: 1 };

type SnapshotRow<T> =
  | { key: string; row: T; height: RowHeight }
  | { key: string };

interface Transition<T> {
  id: number;
  progress: number;
  target: 0 | 1;
  waitingForListing: boolean;
  snapshot: readonly SnapshotRow<T>[];
  heights: readonly RowHeight[];
  liveHeights?: Map<string, RowHeight>;
  replacedExitFactors?: Map<string, ReadonlySet<number>>;
  settledRows?: Set<string>;
}

interface RowMotion<T> {
  path: string;
  transition: Transition<T>;
  height: RowHeight;
}

interface ExitHandoff<T> {
  source: RowMotion<T>;
  replacedFactors: ReadonlySet<number>;
}

export interface FileTreeRenderRow<T> {
  item: EditRow<T>;
  progress?: string;
  motion?: readonly RowMotion<T>[];
  exiting?: boolean;
}

function motionProperty(id: number, index: number) {
  return `--tree-motion-${id}-${index}`;
}

function heightAt(progress: number, { start, end }: RowHeight) {
  return start + (end - start) * progress;
}

function rowMotionKey<T>({ transition, height }: RowMotion<T>) {
  const index = transition.heights.findIndex((candidate) => sameHeight(candidate, height));
  return `${transition.id}-${index}`;
}

function combinedMotionProperty<T>(motion: readonly RowMotion<T>[]) {
  return `--tree-motion-combined-${motion.map(rowMotionKey).join("-")}`;
}

function effectiveHeight<T>(motion: readonly RowMotion<T>[]) {
  return motion.reduce((height, step) => height * heightAt(step.transition.progress, step.height), 1);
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
  const composedRows = useRef(new Map<string, readonly RowMotion<T>[]>());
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
    // A row can be opening with both a parent and a child. After both clocks
    // advance, write their product as an fr value accepted by grid tracks.
    for (const [property, motion] of composedRows.current) {
      root.current?.style.setProperty(property, `${effectiveHeight(motion)}fr`);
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
    for (const property of composedRows.current.keys()) root.current?.style.removeProperty(property);
    composedRows.current.clear();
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

  const inheritedExits = (path: string, rows: readonly FileTreeRenderRow<T>[]) => {
    const handoffs = new Map<string, ExitHandoff<T>>();
    for (const { item, exiting, motion } of rows) {
      if (!exiting || item.kind !== "entry" || !motion) continue;
      const key = treeRowKey(item.row);
      const source = motion.at(-1);
      if (!source || !isTreeDescendant(path, source.path) || !isTreeDescendant(key, path)) continue;
      if (transitions.current.get(source.path) !== source.transition) continue;
      const retainedFactors = new Set(motion.slice(0, -1).map((factor) => factor.transition.id));
      const replacedFactors = new Set<number>();
      for (const [ancestor, transition] of transitions.current) {
        if (isTreeDescendant(path, ancestor) && !retainedFactors.has(transition.id)) {
          replacedFactors.add(transition.id);
        }
      }
      handoffs.set(key, { source, replacedFactors });
    }
    return handoffs;
  };

  const run = (
    path: string,
    target: 0 | 1,
    { snapshot = [], listingRows, takeOver = false }: {
      snapshot?: readonly SnapshotRow<T>[];
      listingRows?: readonly FileTreeRenderRow<T>[];
      takeOver?: boolean;
    } = {},
  ) => {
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
    const listingReady = listingRows !== undefined;
    const inherited = listingRows && inheritedExits(path, listingRows);
    const needsHeightHandoff = listingReady && (Boolean(inherited?.size) || Boolean(existing?.snapshot.length));
    if (existing) removeProgress(root.current, existing);
    const transition: Transition<T> = existing ?? {
      id: nextId.current++, progress: 1 - target, target, snapshot, heights: [FULL_ROW], waitingForListing: false,
    };
    transition.settledRows = undefined;
    if (takeOver) transition.progress = 1;
    if (needsHeightHandoff) {
      // A reopened parent can bring back a partly expanded child. Grow matching
      // rows from their current fractions and finish closing removed rows.
      const progress = transition.progress;
      const liveHeights = new Map<string, RowHeight>();
      transition.snapshot = transition.snapshot.map((entry) => {
        if (!("row" in entry)) return entry;
        const start = heightAt(progress, entry.height);
        liveHeights.set(entry.key, { start, end: 1 });
        return { ...entry, height: { start, end: 0 } };
      });
      if (inherited?.size) {
        const replacedExitFactors = new Map(transition.replacedExitFactors);
        for (const [key, handoff] of inherited) {
          const { source } = handoff;
          // Keep outer factors from the exit and replace its owner's fraction
          // with a child transition starting at exactly that same fraction.
          liveHeights.set(key, { start: heightAt(source.transition.progress, source.height), end: 1 });
          replacedExitFactors.set(key, handoff.replacedFactors);
        }
        transition.replacedExitFactors = replacedExitFactors;
      }
      transition.liveHeights = liveHeights;
      transition.progress = 0;
    } else if (listingReady || (!target && snapshot.length)) {
      transition.snapshot = snapshot;
      transition.liveHeights = undefined;
    }
    const heights = [FULL_ROW, ...transition.snapshot.flatMap((entry) => "row" in entry ? [entry.height] : []), ...(transition.liveHeights?.values() ?? [])];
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

  const syncRows = useCallback((rows: readonly FileTreeRenderRow<T>[]) => {
    const next = new Map<string, readonly RowMotion<T>[]>();
    const liveKeys = new Set<string>();
    for (const { item, exiting, motion } of rows) {
      if (motion && motion.length > 1) next.set(combinedMotionProperty(motion), motion);
      const key = logicalRowKey(item);
      if (exiting || !key) continue;
      liveKeys.add(key);
      if (item.kind === "editor") {
        // A rename input is shown at full height. Cancelling the edit should
        // bring back the file at that same height even mid-transition.
        for (const [path, transition] of transitions.current) {
          if (isTreeDescendant(key, path)) (transition.settledRows ??= new Set()).add(key);
        }
      }
    }
    // A live row or rename editor takes over rendering. Keep its key in the
    // original order so later projections can still anchor neighboring exits.
    for (const transition of transitions.current.values()) {
      if (!transition.snapshot.some((entry) => "row" in entry && liveKeys.has(entry.key))) continue;
      const snapshot = transition.snapshot.map((entry) =>
        "row" in entry && liveKeys.has(entry.key) ? { key: entry.key } : entry);
      transition.snapshot = snapshot.some((entry) => "row" in entry) ? snapshot : [];
    }
    for (const property of composedRows.current.keys()) {
      if (!next.has(property)) root.current?.style.removeProperty(property);
    }
    for (const [property, motion] of next) {
      root.current?.style.setProperty(property, `${effectiveHeight(motion)}fr`);
    }
    composedRows.current = next;
  }, [root]);

  const collapse = (path: string, rows: readonly FileTreeRenderRow<T>[]) => {
    const existing = transitions.current.get(path);
    const takeOver = Boolean(existing?.liveHeights) || [...transitions.current.keys()].some((child) => isTreeDescendant(child, path));
    const snapshot: SnapshotRow<T>[] = [];
    for (const { item, motion, exiting } of rows) {
      if (item.kind !== "entry" || !isTreeDescendant(treeRowKey(item.row), path)) continue;
      const localMotion = motion?.filter((step) => step.path === path || isTreeDescendant(step.path, path)) ?? [];
      if (exiting && !localMotion.length) continue;
      // Take over only the factors controlled by this subtree. The snapshot
      // keeps following any outer animation independently.
      const height = takeOver
        ? { start: 0, end: effectiveHeight(localMotion) }
        : localMotion[0]?.height ?? FULL_ROW;
      snapshot.push({ key: treeRowKey(item.row), row: item.row, height });
      if (snapshot.length > MAX_ANIMATED_TREE_ROWS) break;
    }
    run(path, 0, { snapshot, takeOver });
  };

  return { enabled, revision, transitions, run, collapse, stop, reset, syncRows };
}

function ancestorMotion<T>(key: string, transitions: ReadonlyMap<string, Transition<T>>, rowKey = key): RowMotion<T>[] {
  const motion: RowMotion<T>[] = [];
  for (const [path, transition] of transitions) {
    if (!isTreeDescendant(key, path) || transition.settledRows?.has(rowKey)) continue;
    motion.push({ path, transition, height: transition.liveHeights?.get(rowKey) ?? FULL_ROW });
  }
  return motion;
}

function applyExitHandoffs<T>(key: string, motion: readonly RowMotion<T>[]) {
  const replaced = motion.flatMap(({ transition }) => [...(transition.replacedExitFactors?.get(key) ?? [])]);
  return replaced.length ? motion.filter(({ transition }) => !replaced.includes(transition.id)) : motion;
}

function projectAnimatedRow<T extends FileTreePath>(
  item: EditRow<T>, motion: readonly RowMotion<T>[], exiting = false,
): FileTreeRenderRow<T> {
  if (!motion.length || item.kind !== "entry") return { item };
  const active = applyExitHandoffs(treeRowKey(item.row), motion);
  const step = active[0]!;
  const property = active.length === 1 ? `--tree-motion-${rowMotionKey(step)}` : combinedMotionProperty(active);
  const targetHeight = active.reduce((height, effect) => height * heightAt(effect.transition.target, effect.height), 1);
  return { item, progress: `var(${property}, ${targetHeight}fr)`, motion: active, exiting };
}

export function projectFileTreeMotion<T extends FileTreePath>(
  rows: readonly EditRow<T>[], transitions: ReadonlyMap<string, Transition<T>>,
  bounds: ReadonlyMap<string, { start: number; end: number }>,
): FileTreeRenderRow<T>[] {
  if (!transitions.size) return rows.map((item) => ({ item }));
  const liveKeys = new Set(rows.map(logicalRowKey).filter((key) => key !== undefined));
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
    for (const entry of transition.snapshot) {
      const { key } = entry;
      if (liveKeys.has(key)) {
        anchor = key;
        continue;
      }
      if (!("row" in entry) || projectedExitKeys.has(key)) continue;
      projectedExitKeys.add(key);
      // Keep exits after their nearest surviving predecessor. When the
      // listing arrives, children of a collapsed folder stay below its row.
      const outerMotion = ancestorMotion(folderKey, animated, key);
      const exit = projectAnimatedRow({ kind: "entry", row: entry.row }, [...outerMotion, { path: folderKey, transition, height: entry.height }], true);
      const anchored = exitsAfter.get(anchor);
      if (anchored) anchored.push(exit);
      else exitsAfter.set(anchor, [exit]);
    }
  }
  const result: FileTreeRenderRow<T>[] = [];
  for (const item of rows) {
    const key = logicalRowKey(item);
    // Give a rename input its full height so it can receive focus immediately.
    result.push(item.kind === "entry" ? projectAnimatedRow(item, ancestorMotion(treeRowKey(item.row), animated)) : { item });
    if (key === undefined) continue;
    const exits = exitsAfter.get(key);
    if (exits) result.push(...exits);
  }
  return result;
}
