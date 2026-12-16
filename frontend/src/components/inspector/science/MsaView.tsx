import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { mountMsa, bindReference } from "seqloom/host";
import WorkerFactory from "seqloom/worker/entry?worker";
import { readBytes, SizeLimit } from "./data";
import type { ViewerProps } from "./ViewerHost";

export function MsaView({ filename, url, text, hub, id, observe }: ViewerProps) {
  const host = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation();
  const [large, setLarge] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const theme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    const ext = filename.split(".").pop()?.toLowerCase();
    const format =
      ext === "a3m"
        ? "a3m"
        : ext && ["afa", "fa", "faa", "fasta", "fna"].includes(ext)
          ? "fasta"
          : "auto";
    setFailed(false);
    setLarge(false);
    const panel = mountMsa(host.current!, {
      format,
      source:
        text != null
          ? new TextEncoder().encode(text)
          : async (signal) => {
              try {
                return await readBytes(url!, signal, "msa", observe);
              } catch (error) {
                if (!signal.aborted && error instanceof SizeLimit) setLarge(true);
                throw error;
              }
            },
      signal: controller.signal,
      theme: theme(),
      locale: i18n.language.startsWith("zh") ? "zh" : "en",
      worker: () => new WorkerFactory(),
    });
    const observer = new MutationObserver(
      () => void panel.dispatch({ type: "setTheme", theme: theme() }),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    let binding: ReturnType<typeof bindReference> | undefined;
    void panel.ready
      .then((model) => {
        if (!hub || !id || controller.signal.aborted) return;
        const anchorSha256 = model.getRowSequenceIdentity(0).sha256;
        // SeqLoom synchronously reports both local picks and incoming mappings.
        let receiving = false;
        binding = bindReference(
          panel.controller,
          { sourceSha256: model.source.sha256!, anchorSha256, rowId: model.rows[0]!.id },
          {
            emitAnchorSelection: (event) => hub.emit(id, event),
            subscribeMappedSelection: (receive) =>
              hub.bind(
                id,
                (event) => {
                  receiving = true;
                  try {
                    receive(event);
                  } finally {
                    receiving = false;
                  }
                },
                anchorSha256,
              ),
            reportMapping: ({ status }) => {
              if (status === "unmapped" || status === "ambiguous") {
                if (!receiving) return hub.rejectSource(id, status);
                // A failed target mapping leaves the previous SeqLoom column selected.
                void panel.dispatch({ type: "selection.clear" });
              }
              hub.report(id, status);
            },
          },
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      observer.disconnect();
      binding?.dispose();
      controller.abort();
      panel.dispose();
    };
  }, [filename, url, text, hub, id, observe, i18n.language]);
  return (
    <div className="relative h-full min-h-0">
      {failed && <div role="alert">{t(large ? "science.large" : "science.failed")}</div>}
      <div ref={host} className="h-full overflow-hidden" />
    </div>
  );
}
