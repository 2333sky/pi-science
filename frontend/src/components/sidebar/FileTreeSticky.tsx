import { useLayoutEffect, useState } from "react";
import { ChevronRight, FolderOpen } from "lucide-react";
import { Icon } from "../ui/Icon";
import { stickyFolderLimit, stickyFolders, type FileTreePath } from "./file-tree-layout";

interface StickyRow extends FileTreePath {
  name: string;
  displayName?: string;
}

export function FileTreeSticky<T extends StickyRow>({
  scroller, rows, ancestors, starts, ends, coarsePointer, dropTarget, onToggle,
}: {
  scroller: HTMLElement | null;
  rows: readonly (T | undefined)[];
  ancestors: ReadonlyMap<string, readonly T[]>;
  starts: ReadonlyMap<string, number>;
  ends: ReadonlyMap<string, number>;
  coarsePointer: boolean;
  dropTarget: { path: string; valid: boolean } | null;
  onToggle: (row: T) => void;
}) {
  const rowHeight = coarsePointer ? 44 : 32;
  const [sticky, setSticky] = useState<{ row: T; offset: number }[]>([]);

  useLayoutEffect(() => {
    if (!scroller) return;
    const update = () => {
      const limit = stickyFolderLimit(scroller.clientHeight, rowHeight, coarsePointer);
      const top = scroller.getBoundingClientRect().top + scroller.clientTop;
      const tops = new Map<number, number>();
      const measured = [];
      if (limit && scroller.scrollTop > 0) {
        for (const node of scroller.querySelectorAll<HTMLElement>("[data-file-tree-row]")) {
          const index = Number(node.dataset.fileTreeRow);
          const rect = node.getBoundingClientRect();
          const row = rows[index];
          tops.set(index, rect.top - top);
          tops.set(index + 1, rect.bottom - top);
          if (row) measured.push({ row, index, top: rect.top - top, bottom: rect.bottom - top });
        }
      }
      const next = stickyFolders({ rows: measured, ancestors, starts, ends, tops, limit, rowHeight });
      scroller.style.scrollPaddingTop = `${rowHeight * next.length}px`;
      setSticky((previous) => previous.length === next.length
        && previous.every((item, index) => item.row === next[index]?.row && item.offset === next[index]?.offset)
        ? previous : next);
    };
    const sizes = new ResizeObserver(update);
    sizes.observe(scroller);
    const observeList = () => {
      const list = scroller.querySelector("[data-testid='virtuoso-item-list']") ?? scroller.firstElementChild;
      if (list) sizes.observe(list);
      update();
    };
    const mutations = new MutationObserver(observeList);
    mutations.observe(scroller, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-file-tree-row"] });
    scroller.addEventListener("scroll", update, { passive: true });
    observeList();
    return () => {
      sizes.disconnect();
      mutations.disconnect();
      scroller.removeEventListener("scroll", update);
      scroller.style.removeProperty("scroll-padding-top");
    };
  }, [ancestors, coarsePointer, ends, rowHeight, rows, scroller, starts]);

  if (!scroller || !sticky.length) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10">
      {sticky.map(({ row, offset }) => (
        <div key={row.path} className="overflow-hidden" style={{ height: rowHeight }}>
          <div
            data-file-tree-sticky={row.path}
            data-file-drop-path={row.path}
            data-file-drop-directory="true"
            data-drop-state={dropTarget?.path === row.path ? dropTarget.valid ? "valid" : "invalid" : undefined}
            className="data-[drop-state=valid]:bg-accent-soft/55 data-[drop-state=valid]:ring-2 data-[drop-state=valid]:ring-inset data-[drop-state=valid]:ring-accent/60 pointer-events-auto flex h-full min-w-0 cursor-pointer items-center gap-2 border-b border-border/45 bg-surface-raised pr-2 text-ui-caption text-text hover:bg-[color-mix(in_srgb,var(--surface-raised),var(--text)_6%)]"
            style={{ paddingLeft: 8 + row.depth * 14, transform: `translateY(${offset}px)` }}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => onToggle(row)}
            title={row.path}
          >
            <Icon icon={ChevronRight} size="xs" className="shrink-0 rotate-90" />
            <Icon icon={FolderOpen} size="sm" className="shrink-0" />
            <span className="truncate">{row.displayName ?? row.name}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
