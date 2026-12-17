import { describe, expect, it } from "vitest";
import { activeFileTreeGroup, indexFileTree, projectStickyRows, stickyFolderLimit, stickyFolders, type FileTreePath } from "./file-tree-layout";

const rows: FileTreePath[] = [
  { path: "a/compact", compactRootPath: "a", isDir: true, depth: 0 },
  { path: "a/compact/left", isDir: true, depth: 1 },
  { path: "a/compact/left/x", isDir: false, depth: 2 },
  { path: "a/compact/right", isDir: true, depth: 1 },
  { path: "a/compact/right/x", isDir: false, depth: 2 },
  { path: "alphabet", isDir: true, depth: 0 },
];
const layout = indexFileTree(rows);

describe("file tree layout", () => {
  it("indexes the visible ancestors and exclusive subtree bounds of compact paths", () => {
    expect(layout.ancestors.get(rows[2]!.path)).toEqual(rows.slice(0, 2));
    expect(layout.ancestors.get(rows[4]!.path)).toEqual([rows[0], rows[3]]);
    expect(layout.ancestors.get("alphabet")).toEqual([]);
    expect(layout.bounds.get("a/compact")).toEqual({ start: 0, end: 5 });
    expect(layout.bounds.get("a/compact/left")).toEqual({ start: 1, end: 3 });
  });

  it("uses the selected file's real parent, with focus as the fallback", () => {
    expect(activeFileTreeGroup(layout.directories, rows[4]!.path, rows[2]!.path)).toBe(rows[3]!.path);
    expect(activeFileTreeGroup(layout.directories, null, rows[2]!.path)).toBe(rows[1]!.path);
    expect(activeFileTreeGroup(layout.directories, "missing/x", rows[2]!.path)).toBeUndefined();
  });

  it("pushes out the leaving folder while retaining its unmounted ancestor", () => {
    const measure = (scroll: number) => {
      const tops = new Map([1, 2, 3, 4, 5].map((index) => [index, index * 32 - scroll]));
      return stickyFolders({
        rows: rows.slice(1, 5).map((row, offset) => ({
          row, index: offset + 1, top: tops.get(offset + 1)!, bottom: tops.get(offset + 2)!,
        })),
        ancestors: layout.ancestors,
        starts: new Map([...layout.bounds].map(([path, bound]) => [path, bound.start])),
        ends: new Map([...layout.bounds].map(([path, bound]) => [path, bound.end])),
        tops, limit: 2, rowHeight: 32,
      });
    };
    expect(measure(48)).toEqual([{ row: rows[0], offset: 0 }, { row: rows[1], offset: -16 }]);
    expect(measure(64)).toEqual([{ row: rows[0], offset: 0 }]);
    expect(measure(72)).toEqual([{ row: rows[0], offset: 0 }, { row: rows[3], offset: 0 }]);
    expect(measure(48)).toEqual([{ row: rows[0], offset: 0 }, { row: rows[1], offset: -16 }]);
  });

  it("projects branch boundaries around inline editors and exiting rows", () => {
    const projected = projectStickyRows(rows, [
      { item: { kind: "entry", row: rows[0]! } },
      { item: { kind: "editor", indent: 1 } },
      ...rows.slice(1).map((row) => ({ item: { kind: "entry" as const, row } })),
    ], layout, { mode: "create", kind: "file", dir: "a/compact", anchor: "a/compact" });
    expect(projected.starts.get("a/compact/left")).toBe(2);
    expect(projected.ends.get("a/compact")).toBe(6);
    expect(projected.ancestors.get("a/compact/")).toEqual([rows[0]]);

    const collapsed = [rows[0]!, rows[1]!, ...rows.slice(3)];
    const exiting = projectStickyRows(collapsed, rows.map((row, index) => ({
      item: { kind: "entry", row }, exiting: index === 2,
    })), indexFileTree(collapsed));
    expect(exiting.ends.get("a/compact/left")).toBe(3);
    expect(exiting.starts.get("a/compact/right")).toBe(3);
  });

  it("reserves space for ordinary rows at desktop and touch sizes", () => {
    expect(stickyFolderLimit(500, 32, false)).toBe(3);
    expect(stickyFolderLimit(500, 44, true)).toBe(2);
    expect(stickyFolderLimit(130, 32, false)).toBe(2);
    expect(stickyFolderLimit(120, 44, true)).toBe(0);
  });
});
