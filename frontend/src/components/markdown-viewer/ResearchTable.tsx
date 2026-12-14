import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { saveTextWithFeedback } from "../../lib/shared/download";
import { useUiStore } from "../../lib/ui";

export function ResearchTable({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const id = useId();
  const table = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState("");
  const openInspector = useUiStore(state => state.openInspector);
  function tsv() {
    return Array.from(table.current!.querySelectorAll("tr"), row =>
      Array.from(row.cells, cell => cell.textContent.replace(/[\t\r\n]+/g, " ").trim()).join("\t"),
    ).join("\n");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(tsv());
      setFeedback(t("conversation.copied"));
    } catch {
      setFeedback(t("conversation.copyFailed"));
    }
  }
  function inspect() {
    const filename = "table.tsv";
    openInspector({ variant: "artifact", inlineTable: true, title: filename, filename, activeVersion: id, versions: [{ id, content: tsv() }] });
  }
  return <div className="research-table">
    <div ref={table} tabIndex={0} className="overflow-x-auto [overflow-wrap:normal] [&_tbody_tr:hover]:bg-surface-2">{children}</div>
    <div data-quote-exclude="" className="flex select-none flex-wrap items-center justify-end gap-x-4 text-xs text-muted [&_button]:min-h-8 [&_button:hover]:text-accent">
      <span role="status">{feedback}</span>
      <button type="button" onClick={copy}>{t("conversation.copyTable")}</button>
      <button type="button" onClick={() => void saveTextWithFeedback(tsv(), "table.tsv")}>{t("conversation.exportTable")}</button>
      <button type="button" onClick={inspect}>{t("conversation.inspectTable")}</button>
    </div>
  </div>;
}
