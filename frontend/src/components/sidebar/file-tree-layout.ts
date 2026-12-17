import { parentDir, type EditRow, type InlineFileEdit } from "../../lib/workspace/inline-file-edit";

export interface FileTreePath {
  path: string;
  depth: number;
  isDir: boolean;
  compactRootPath?: string;
}

export function treeRowKey(row: FileTreePath) {
  return row.compactRootPath ?? row.path;
}

export function logicalRowKey<T extends FileTreePath>(item: EditRow<T>) {
  const entry = item.kind === "entry" ? item.row : item.replaces;
  return entry && treeRowKey(entry);
}

export function isTreeDescendant(path: string, directory: string) {
  return path.startsWith(directory + "/");
}

export function indexFileTree<T extends FileTreePath>(entries: readonly T[]) {
  const directories = new Map<string, T>();
  const ancestors = new Map<string, readonly T[]>();
  const bounds = new Map<string, { start: number; end: number }>();
  const stack: T[] = [];
  const close = (end: number) => bounds.get(stack.pop()!.path)!.end = end;
  entries.forEach((entry, index) => {
    while (stack.length && !isTreeDescendant(treeRowKey(entry), stack.at(-1)!.path)) close(index);
    ancestors.set(entry.path, [...stack]);
    if (entry.isDir) {
      directories.set(entry.path, entry);
      bounds.set(entry.path, { start: index, end: entries.length });
      stack.push(entry);
    }
  });
  return { directories, ancestors, bounds };
}

export function activeFileTreeGroup<T extends FileTreePath>(
  directories: ReadonlyMap<string, T>, activeFile: string | null, focusedPath: string | null,
) {
  const path = activeFile ?? focusedPath;
  return path ? directories.get(parentDir(path))?.path : undefined;
}

/** Resolve logical folder boundaries to virtual indices, including inline editor and exit rows. */
export function projectStickyRows<T extends FileTreePath>(
  displayedEntries: readonly T[],
  rows: readonly { item: EditRow<T>; exiting?: boolean }[],
  layout: ReturnType<typeof indexFileTree<T>>,
  edit?: InlineFileEdit,
) {
  const starts = new Map<string, number>();
  const ends = new Map<string, number>();
  const renderedIndices = new Map<string, number>();
  const renamedPath = edit?.mode === "rename" ? edit.path : undefined;
  const editorPath = renamedPath ?? (edit?.mode === "create" ? edit.dir : undefined);
  const owner = editorPath ? displayedEntries.find((entry) => entry.path === editorPath) : undefined;
  const ancestors = new Map(layout.ancestors);
  let editorIndex: number | undefined;
  const entries = rows.map(({ item, exiting }, index) => {
    if (item.kind === "editor") {
      editorIndex = index;
      if (renamedPath) return owner;
      if (owner) return { ...owner, path: `${owner.path}/`, isDir: false };
      return undefined;
    }
    if (exiting) {
      // A shrinking row still occupies a scroll slot. Walk to the closest
      // visible ancestor with live children, skipping the collapsed folder.
      let path = parentDir(treeRowKey(item.row));
      while (path) {
        const directory = layout.directories.get(path);
        const bound = layout.bounds.get(path);
        if (directory && bound && bound.end > bound.start + 1) {
          ancestors.set(item.row.path, [...(layout.ancestors.get(path) ?? []), directory]);
          break;
        }
        path = parentDir(path);
      }
      return item.row;
    }
    renderedIndices.set(item.row.path, index);
    return item.row;
  });
  for (const [path, { end }] of layout.bounds) {
    const start = renderedIndices.get(path);
    if (start === undefined) continue;
    starts.set(path, start);
    // A rename editor can replace the first row after a subtree.
    const after = displayedEntries[end];
    const endIndex = after ? renderedIndices.get(after.path) ?? editorIndex : rows.length;
    if (endIndex !== undefined) ends.set(path, endIndex);
  }
  if (owner && !renamedPath) {
    ancestors.set(`${owner.path}/`, [...(ancestors.get(owner.path) ?? []), owner]);
  }
  return { entries, starts, ends, ancestors };
}

export function stickyFolderLimit(height: number, rowHeight: number, coarsePointer: boolean) {
  return Math.max(0, Math.min(coarsePointer ? 2 : 3, Math.floor(height / rowHeight) - 2));
}

interface StickyGeometry<T> {
  rows: readonly { row: T; top: number; bottom: number; index: number }[];
  ancestors: ReadonlyMap<string, readonly T[]>;
  starts: ReadonlyMap<string, number>;
  ends: ReadonlyMap<string, number>;
  tops: ReadonlyMap<number, number>;
  limit: number;
  rowHeight: number;
}

export function stickyFolders<T extends FileTreePath>({
  rows, ancestors, starts, ends, tops, limit, rowHeight,
}: StickyGeometry<T>) {
  const result: { row: T; offset: number }[] = [];
  const first = rows[0];
  if (!first) return result;
  for (let level = 0; level < limit; level += 1) {
    const slotTop = level * rowHeight;
    const current = rows.find(({ top, bottom }) => top <= slotTop && bottom > slotTop);
    if (!current) break;
    const chain = ancestors.get(current.row.path) ?? [];
    const folder = chain[level] ?? (chain.length === level && current.row.isDir ? current.row : undefined);
    if (!folder) break;
    const start = starts.get(folder.path);
    const end = ends.get(folder.path);
    if (start === undefined || end === undefined || end <= start + 1) break;
    // The row may have left Virtuoso's window. Its logical index tells us which
    // side of the window it is on. Nearby boundaries have measured coordinates.
    const headerTop = tops.get(start) ?? (start < first.index ? -Infinity : Infinity);
    if (headerTop >= slotTop) break;
    const boundary = tops.get(end) ?? Infinity;
    result.push({ row: folder, offset: Math.min(0, boundary - slotTop - rowHeight) });
  }
  return result;
}
