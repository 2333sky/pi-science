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
}: {
  table: TableData;
  hub: CoordinateHub;
  id: string;
  column: string;
}) {
  const { t } = useTranslation();
  const list = useRef<VirtuosoHandle>(null);
  const [selected, select] = useState(-1);
  const index = table.columns.indexOf(column);
  const positions = useMemo(
    () => table.rows.map((row) => (/^[1-9]\d*$/.test(row[index] ?? "") ? Number(row[index]) : 0)),
    [table, index],
  );
  const lookup = useMemo(() => {
    const map = new Map<number, number>();
    positions.forEach((key, i) => map.set(key, map.has(key) ? -1 : i));
    return map;
  }, [positions]);
  const valid = index >= 0 && table.columns.lastIndexOf(column) === index;
  useEffect(
    () =>
      !valid
        ? undefined
        : hub.bind(id, (event) => {
            select(-1);
            if (event.intent === "clear") return;
            const row = lookup.get(Number(event.keys[0]));
            if (row === undefined || row < 0 || event.keys.length !== 1)
              return hub.report(id, row === undefined ? "unmapped" : "ambiguous");
            select(row);
            list.current?.scrollToIndex({ index: row, align: "center" });
            hub.report(id, "mapped");
          }),
    [id, hub, lookup, valid],
  );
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
            aria-pressed={selected === i}
            className="w-full border-b border-border py-2 text-left hover:bg-surface-2 aria-pressed:bg-blue-500/20"
            onClick={() => {
              select(i);
              hub.select(id, positions[i]!);
            }}
          >
            {cells(row)}
          </button>
        )}
      />
    </div>
  );
}
