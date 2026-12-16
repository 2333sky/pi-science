import { useEffect, useRef, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso";
import type { TableData } from "../TablePreview";
import type { CoordinateHub } from "./hub";

export function LinkedTable({
  table,
  hub,
  id,
  column,
  anchorSha256,
}: {
  table: TableData;
  hub: CoordinateHub;
  id: string;
  column: string;
  anchorSha256?: string;
}) {
  const { t } = useTranslation();
  const list = useRef<VirtuosoHandle>(null);
  const [selected, select] = useState<number | null>(null);
  const index = table.columns.indexOf(column);
  const positions = useMemo(
    () => table.rows.map((row) => (/^[1-9]\d*$/.test(row[index] ?? "") ? Number(row[index]) : 0)),
    [table, index],
  );
  const lookup = useMemo(() => {
    const map = new Map<number, number[]>();
    positions.forEach((key, i) => {
      if (!key || !Number.isSafeInteger(key)) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(i);
    });
    return map;
  }, [positions]);
  const valid = index >= 0 && table.columns.lastIndexOf(column) === index;
  useEffect(() => {
    select(null);
    if (!valid || !anchorSha256) {
      hub.report(id, "unverified");
      return () => hub.report(id, undefined);
    }
    return hub.bind(
      id,
      (event) => {
        select(null);
        if (event.intent === "clear") return;
        if (event.keys.length !== 1) return hub.report(id, "ambiguous");
        const pos = Number(event.keys[0]),
          rows = lookup.get(pos);
        if (!rows) return hub.report(id, "unmapped");
        select(pos);
        list.current?.scrollToIndex({ index: rows[0]!, align: "center" });
        hub.report(id, "mapped");
      },
      anchorSha256,
    );
  }, [id, hub, lookup, valid, anchorSha256]);
  if (!valid) return <div role="alert">{t("science.column")}</div>;
  const cells = (values: string[]) =>
    values.map((v, i) => (
      <span className="inline-block w-32 truncate px-2" key={i} title={v}>
        {v}
      </span>
    ));
  return (
    <div
      className="flex h-full min-w-full flex-col text-xs"
      style={{ width: table.columns.length * 128 }}
    >
      {table.truncated && <span role="status">{t("science.truncated")}</span>}
      <div className="font-semibold">{cells(table.columns)}</div>
      <Virtuoso
        ref={list}
        data={table.rows}
        itemContent={(i, row) => (
          <button
            aria-pressed={selected === (positions[i] || -i - 1)}
            className="w-full border-b border-border py-2 text-left hover:bg-surface-2 aria-pressed:bg-blue-500/20"
            onClick={() => {
              const pos = positions[i]!;
              select(pos || -i - 1);
              if (anchorSha256) hub.select(id, pos);
            }}
          >
            {cells(row)}
          </button>
        )}
      />
    </div>
  );
}
