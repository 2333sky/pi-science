import { useCallback, useEffectEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { scienceKind, type ScienceKind } from "@pi-science/contracts/viewers";
import {
  panelSchema,
  workbenchSchema,
  type SavedBoard,
  type Panel,
  type Workbench,
} from "@pi-science/contracts/workbench";
import type { Inspector } from "@/types/thread";
import { ApiError, apiRequest } from "@/lib/client/api";
import { ViewerHost } from "./ViewerHost";
import { CoordinateHub, type Status } from "./hub";
import { useInspectorEdit } from "@/lib/ui/use-inspector-edit";
import { sourceUrl, probe } from "./data";

type Entry = Extract<Inspector, { variant: "workbench" }>;
type Summary = { id: string; revision: number; title: string };
function makePanel(path: string, sha256?: string) {
  return panelSchema.safeParse({
    id: crypto.randomUUID(),
    source: { path, sha256, binding: sha256 ? "artifact" : "live" },
    viewerId: "science." + (scienceKind(path) ?? "msa"),
    settingsVersion: 1,
  });
}

type Seen = Map<string, { hash: string; etag: string | null }>;
function PanelView({
  seen,
  hidden,
  cwd,
  board,
  revision,
  busy,
  onTableMismatch,
  panel,
  hub,
}: {
  cwd: string;
  board: string;
  revision: number;
  busy: boolean;
  onTableMismatch: (panel: Panel) => void;
  seen: Seen;
  hidden: boolean;
  panel: Panel;
  hub: CoordinateHub;
}) {
  const { t } = useTranslation();
  const url = sourceUrl(cwd, board, panel.source, revision);
  const densityUrl = panel.density && sourceUrl(cwd, board, panel.density, revision);
  const mappingUrl = panel.mapping && sourceUrl(cwd, board, panel.mapping, revision);
  const [sizes, setSizes] = useState<Record<string, number>>({});
  // A new snapshot URL replaces the previous input. Never charge both versions.
  const bytes = [url, densityUrl, mappingUrl].reduce(
    (total, key) => total + (key ? (sizes[key] ?? 0) : 0),
    0,
  );
  const largeInput = bytes > 8 * 1024 * 1024;
  const [visited, setVisited] = useState(!hidden);
  useEffect(() => {
    if (!hidden) {
      setVisited(true);
      return;
    }
    if (largeInput) {
      setVisited(false);
      return;
    }
    // Release dormant workers and decoded data after a short tab-switch grace period.
    const timer = setTimeout(() => setVisited(false), 30000);
    return () => clearTimeout(timer);
  }, [hidden, largeInput]);
  const [content, setContent] = useState<{ url: string; hash: string }>();
  const observe = useCallback(
    (url: string, hash: string, etag: string | null, size: number) => {
      setSizes((prev) => (prev[url] === size ? prev : { ...prev, [url]: size }));
      seen.set(panel.id + url, { hash, etag });
      if (panel.viewerId === "science.table") {
        setContent({ url, hash });
      }
    },
    [panel.id, panel.viewerId, seen],
  );
  const tableHash = content?.url === url ? content.hash : undefined;
  useEffect(() => {
    if (!busy && tableHash && panel.anchorSha256 && panel.tableSha256 !== tableHash)
      onTableMismatch(panel);
  }, [busy, tableHash, panel, onTableMismatch]);
  const [stale, setStale] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    setStale(false);
  }, [url, densityUrl, mappingUrl, reload]);
  useEffect(() => {
    const abort = new AbortController();
    const urls = [
      !panel.density?.sha256 && densityUrl,
      !panel.source.sha256 && url,
      !panel.mapping?.sha256 && mappingUrl,
    ].filter((v): v is string => !!v);
    if (hidden || !visited || !urls.length) return;
    let baseline: string[] | undefined;
    async function check() {
      try {
        const tags = await Promise.all(urls.map((u) => probe(u, abort.signal)));
        if (abort.signal.aborted) return;
        if (
          tags.some((tag, i) => {
            const loaded = seen.get(panel.id + urls[i])?.etag;
            return tag && loaded && tag !== loaded;
          })
        )
          setStale(true);
        if (!baseline) baseline = tags.map((tag) => tag ?? "");
        else if (tags.some((tag, i) => tag && tag !== baseline![i])) setStale(true);
      } catch {
        if (!abort.signal.aborted) setStale(true);
      }
    }
    void check();
    const timer = setInterval(() => void check(), 10000);
    window.addEventListener("focus", check);
    return () => {
      abort.abort();
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [
    url,
    mappingUrl,
    densityUrl,
    panel.density?.sha256,
    reload,
    seen,
    panel.id,
    visited,
    hidden,
    panel.source.sha256,
    panel.mapping?.sha256,
  ]);
  useEffect(() => {
    if (stale) hub.invalidate();
  }, [stale, hub]);
  if (!visited) return null;
  if (stale)
    return (
      <button
        onClick={() => {
          for (const u of [url, densityUrl, mappingUrl]) if (u) seen.delete(panel.id + u);
          setReload((n) => n + 1);
        }}
      >
        {t("science.stale")} · {t("science.reload")}
      </button>
    );
  return (
    <ViewerHost
      key={url + reload}
      observe={observe}
      anchorSha256={tableHash && panel.tableSha256 === tableHash ? panel.anchorSha256 : undefined}
      kind={panel.viewerId.slice(8) as ScienceKind}
      filename={panel.source.path.split("/").pop()!}
      url={url}
      densityUrl={densityUrl}
      mappingUrl={mappingUrl}
      column={panel.column}
      hub={hub}
      id={panel.id}
    />
  );
}

export default function ScientificWorkbench({
  data,
  visible: inspectorVisible = true,
  tabId,
  controls,
}: {
  data: Entry;
  visible?: boolean;
  tabId?: string;
  controls?: ReactNode;
}) {
  const { t } = useTranslation();
  const { cwd } = data;
  const [pageHidden, setPageHidden] = useState(() => document.hidden);
  useEffect(() => {
    const update = () => setPageHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const [board, setBoard] = useState<SavedBoard>(() => ({
    id: crypto.randomUUID(),
    revision: 0,
    spec: { title: data.title, template: "auto", panels: [] },
  }));
  const { spec, id, revision } = board;
  const { panels, template } = spec;
  const [list, setList] = useState<Summary[]>([]);
  const [path, setPath] = useState("");
  const [error, setError] = useState("");
  const [running, setBusy] = useState(false);
  const [seen] = useState<Seen>(() => new Map());
  const [dirty, setDirty] = useState(false);
  const onTableMismatch = useCallback((table: Panel) => {
    setDirty(true);
    setBoard((current) => ({
      ...current,
      spec: {
        ...current.spec,
        panels: current.spec.panels.map((p) =>
          p === table ? { ...p, anchorSha256: undefined, tableSha256: undefined } : p,
        ),
      },
    }));
  }, []);
  const [copyFrom, setCopyFrom] = useState<{ id: string; revision: number }>();
  const [refreshKey, setRefreshKey] = useState(0);
  const [changed, setChanged] = useState(false);
  const { saving, save: saveDraft } = useInspectorEdit(
    tabId,
    dirty,
    dirty && !running && panels.length > 0,
    () => run(save),
  );
  const busy = running || saving;
  const [active, setActive] = useState("");
  const [narrow, setNarrow] = useState(true);
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [hub] = useState(
    () => new CoordinateHub((key, status) => setStatuses((prev) => ({ ...prev, [key]: status }))),
  );
  const root = useRef<HTMLDivElement>(null);
  const [conflict, setConflict] = useState(false);
  const sync = useEffectEvent((event: Event) => {
    const next = (event as CustomEvent<Summary & { cwd: string }>).detail;
    if (next.cwd !== cwd) return;
    if (next.id !== id || next.revision <= revision) return loadList();
    if (dirty || busy) setConflict(true);
    else void run(() => open(id));
  });
  useEffect(() => {
    const listener = (event: Event) => sync(event);
    window.addEventListener("workbench.synced", listener);
    return () => window.removeEventListener("workbench.synced", listener);
  }, []);
  const processed = useRef("");
  const pending = useRef<{ board: SavedBoard; request: string } | null>(null);
  const api = (suffix = "") => "/api/workbenches" + suffix + "?" + new URLSearchParams({ cwd });
  const refresh = () => apiRequest<Summary[]>(api()).then(setList);
  const reconcile = useEffectEvent((items: Summary[]) => {
    setList(items);
    if (!revision || busy) return;
    const latest = items.find((item) => item.id === id);
    if (!latest || latest.revision <= revision) return;
    if (dirty) setConflict(true);
    else void run(() => open(id));
  });
  const loadList = useEffectEvent(() => {
    void apiRequest<Summary[]>(api())
      .then((items) => reconcile(items))
      .catch(() => setError(t("science.failed")));
  });
  useEffect(() => {
    if (!inspectorVisible || pageHidden) return;
    loadList();
    const check = () => {
      if (!document.hidden) loadList();
    };
    const timer = setInterval(check, 15000);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [cwd, inspectorVisible, pageHidden]);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setNarrow(entry!.contentRect.width < 760));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  function edit(patch: Partial<Workbench>) {
    if (busy) return;
    setDirty(true);
    setError("");
    setBoard((b) => ({ ...b, spec: { ...b.spec, ...patch } }));
  }
  function add(path: string, sha?: string) {
    const result = makePanel(path, sha);
    if (!result.success || panels.length >= 8) return setError(t("science.invalid"));
    edit({ panels: [...panels, result.data] });
    setMaximized("");
    setActive(result.data.id);
    setPath("");
  }
  const addFromPreview = useEffectEvent(() => {
    if (data.boardId) {
      const key = data.boardId;
      if (!dirty || window.confirm(t("science.discard"))) void run(() => open(key));
    } else if (data.path) add(data.path, data.sha256);
  });
  useEffect(() => {
    if (busy || processed.current === data.token) return;
    processed.current = data.token;
    addFromPreview();
  }, [data.token, busy]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.message === "input_changed") setChanged(true);
      else if (e instanceof ApiError && e.message === "input_too_large")
        setError(t("science.tooLargeToSave", { path: (e.detail as { path: string }).path }));
      else if (e instanceof ApiError && e.message === "input_pending")
        setError(t("science.pending", { path: (e.detail as { path: string }).path }));
      else if (e instanceof ApiError && e.status === 409) setConflict(true);
      else setError(t("science.failed"));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function open(key: string) {
    const next = await apiRequest<SavedBoard>(api("/" + key));
    setCopyFrom(undefined);
    setChanged(false);
    if (next.id !== id) {
      seen.clear();
      setStatuses({});
      setRefreshKey((n) => n + 1);
    }
    setBoard({ ...next, spec: workbenchSchema.parse(next.spec) });
    setActive("");
    setMaximized("");
    setConflict(false);
    setDirty(false);
  }
  async function save() {
    if (!workbenchSchema.safeParse(spec).success) throw new Error("invalid");
    const observed = Object.fromEntries(
      panels.map((p) => [
        p.id,
        Object.fromEntries(
          (["source", "density", "mapping"] as const).flatMap((role) => {
            const s = p[role];
            if (!s || s.sha256) return [];
            const info = seen.get(p.id + sourceUrl(cwd, id, s));
            return info ? [[role, info.hash]] : [];
          }),
        ),
      ]),
    );
    if (pending.current?.board !== board) pending.current = { board, request: crypto.randomUUID() };
    await apiRequest(api(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        expected_revision: revision,
        observed,
        copyFrom,
        request_id: pending.current.request,
        spec,
      }),
    });
    await open(id);
    void refresh().catch(() => setError(t("science.failed")));
  }
  function reset() {
    setCopyFrom(undefined);
    setChanged(false);
    seen.clear();
    setConflict(false);
    setDirty(false);
    setActive("");
    setError("");
    setBoard({
      id: crypto.randomUUID(),
      revision: 0,
      spec: { title: data.title, template: "auto", panels: [] },
    });
  }
  const [maximized, setMaximized] = useState("");
  const tabs =
    (narrow && panels.length > 2) ||
    template === "single" ||
    panels.some((p) => p.id === maximized);
  const selected = panels.some((p) => p.id === active) ? active : panels[0]?.id;
  const capacity =
    template === "rows-2" || template === "cols-2" ? 2 : template.startsWith("main-") ? 3 : 4;
  const start = tabs
    ? 0
    : Math.floor(
        Math.max(
          0,
          panels.findIndex((p) => p.id === selected),
        ) / capacity,
      ) * capacity;
  const visible = Math.min(capacity, panels.length - start);
  const rows = narrow || template === "rows-2";
  const cols = visible < 2 || tabs ? 1 : visible >= 3 ? 2 : rows ? 1 : 2;
  const count = tabs ? 1 : visible >= 3 ? 2 : Math.max(1, visible / cols);
  const tracks = (n: number, r = 0.5) =>
    n === 1 ? "minmax(0,1fr)" : "minmax(0," + r + "fr) minmax(0," + (1 - r) + "fr)";
  const input = "rounded border border-border bg-surface px-2 py-1";
  return (
    <div ref={root} className="flex h-full flex-col gap-2 p-2 text-xs text-text">
      <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-center gap-2">
        <input
          aria-label={t("science.title")}
          className={input + " w-32 grow"}
          maxLength={120}
          value={spec.title}
          onChange={(e) => edit({ title: e.target.value })}
        />
        <span>
          {revision ? "v" + revision : ""}
          {dirty ? " *" : ""}
        </span>
        <button
          className={input}
          disabled={!dirty || !panels.length}
          onClick={() => void saveDraft()}
        >
          {t("science.save")}
        </button>
        <select
          className={input + " max-w-40"}
          aria-label={t("science.open")}
          value=""
          onChange={(e) => {
            const key = e.target.value;
            if (dirty && !window.confirm(t("science.discard"))) return;
            if (key === "new") reset();
            else void run(() => open(key));
          }}
        >
          <option value="" disabled>
            {t("science.open")}
          </option>
          <option value="new">{t("science.new")}</option>
          {list.map((s) => (
            <option value={s.id} key={s.id}>
              {s.title} · v{s.revision}
            </option>
          ))}
        </select>
        {!!revision && (
          <button
            onClick={() => {
              if (window.confirm(t("science.delete")))
                void run(async () => {
                  await apiRequest(api("/" + id) + "&revision=" + revision, { method: "DELETE" });
                  reset();
                  await refresh();
                });
            }}
          >
            {t("science.remove")}
          </button>
        )}
        {controls}
        <form
          className="flex w-full gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add(path.trim());
          }}
        >
          <input
            className={input + " min-w-0 flex-1"}
            aria-label={t("science.path")}
            placeholder={t("science.path")}
            value={path}
            onChange={(e) => setPath(e.target.value)}
          />
          <button disabled={!path || panels.length >= 8}>{t("science.append")}</button>
          <select
            className={input}
            aria-label={t("science.layout")}
            value={template}
            onChange={(e) => edit({ template: e.target.value as Workbench["template"] })}
          >
            {(
              [
                "auto",
                "single",
                "cols-2",
                "rows-2",
                "main-left-2",
                "main-top-2",
                "grid-2x2",
              ] as const
            ).map((k) => (
              <option key={k} value={k}>
                {t(`science.${k}`)}
              </option>
            ))}
          </select>
        </form>
      </fieldset>
      {changed && (
        <div role="alert">
          {t("science.changed")}
          <button
            className={input}
            disabled={busy}
            onClick={() => {
              hub.invalidate();
              seen.clear();
              setRefreshKey((n) => n + 1);
              setChanged(false);
            }}
          >
            {t("science.reload")}
          </button>
        </div>
      )}
      {conflict && (
        <fieldset disabled={busy} role="alert">
          {t("science.conflict")}
          <button className={input} onClick={() => setConflict(false)}>
            {t("science.keep")}
          </button>
          <button className={input} onClick={() => void run(() => open(id))}>
            {t("science.reload")}
          </button>
          <button
            className={input}
            onClick={() => {
              setCopyFrom({ id, revision });
              setBoard({ ...board, id: crypto.randomUUID(), revision: 0 });
              setConflict(false);
              setDirty(true);
            }}
          >
            {t("science.copy")}
          </button>
        </fieldset>
      )}
      {error && (
        <div role="alert" className="text-error-text">
          {error}
        </div>
      )}
      {(tabs || panels.length > capacity) && (
        <div className="flex gap-2">
          {panels.map((p) => (
            <button
              className="truncate aria-pressed:font-bold"
              aria-pressed={selected === p.id}
              key={p.id}
              onClick={() => {
                setActive(p.id);
                setMaximized("");
              }}
            >
              {p.source.path}
            </button>
          ))}
        </div>
      )}
      <div
        className="relative grid min-h-0 flex-1 gap-2"
        style={{
          gridTemplateColumns: tracks(cols, spec.splitX),
          gridTemplateRows: tracks(count, spec.splitY),
        }}
      >
        {panels.map((p, index) => {
          const main = visible === 3 && template !== "grid-2x2" && !tabs && index === start;
          const hidden = tabs ? selected !== p.id : index < start || index >= start + capacity;
          const update = (patch: Partial<Panel>, field: HTMLInputElement) => {
            const result = panelSchema.safeParse({ ...p, ...patch });
            if (!result.success) {
              field.value = field.defaultValue;
              setError(t("science.invalid"));
              return;
            }
            hub.invalidate();
            setStatuses((prev) => {
              const next = { ...prev };
              delete next[p.id];
              return next;
            });
            edit({ panels: panels.map((item) => (item === p ? result.data : item)) });
          };
          return (
            <section
              key={p.id}
              className="min-h-0 min-w-0 overflow-hidden rounded border border-border"
              style={{
                display: hidden ? "none" : "flex",
                flexDirection: "column",
                gridArea: tabs
                  ? "1 / 1"
                  : main
                    ? template === "main-top-2"
                      ? "1 / 1 / 2 / 3"
                      : "1 / 1 / 3 / 2"
                    : undefined,
              }}
            >
              <fieldset
                disabled={busy}
                className="flex min-w-0 items-center gap-2 bg-surface-2 px-2 py-1"
              >
                <span title={p.source.path} className="flex-1 truncate">
                  {p.source.path}
                </span>
                <span>
                  {[p.source, p.mapping, p.density].some((s) => s?.binding === "live-unpinned")
                    ? t("science.live-unpinned")
                    : [p.source, p.mapping, p.density].every((s) => !s || s.sha256)
                      ? t("science.locked")
                      : t("science.live")}
                </span>
                <span role="status">{statuses[p.id] ? t(`science.${statuses[p.id]}`) : null}</span>
                {panels.length > 1 && (
                  <button
                    aria-label={t("science.maximize")}
                    aria-pressed={maximized === p.id}
                    onClick={() => {
                      setActive(p.id);
                      setMaximized(maximized === p.id ? "" : p.id);
                    }}
                  >
                    ⤢
                  </button>
                )}
                {panels.length > 1 && (
                  <button
                    onClick={() => {
                      const copy = panels.slice();
                      const target = (index + 1) % copy.length;
                      copy[index] = copy[target]!;
                      copy[target] = p;
                      edit({ panels: copy });
                    }}
                  >
                    {t("science.swap")}
                  </button>
                )}
                <button
                  aria-label={t("science.close")}
                  onClick={() => edit({ panels: panels.filter((item) => item !== p) })}
                >
                  ×
                </button>
              </fieldset>
              {p.viewerId === "science.molecule" && (
                <input
                  disabled={busy}
                  className={input}
                  key={"density" + p.density?.path}
                  defaultValue={p.density?.path}
                  placeholder={t("science.density")}
                  aria-label={t("science.density")}
                  onChange={() => setDirty(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const path = e.target.value.trim();
                    if (path === (p.density?.path ?? "")) return;
                    update(
                      { density: path ? { path, binding: "live" } : undefined },
                      e.currentTarget,
                    );
                  }}
                />
              )}
              {(p.viewerId === "science.table" || p.viewerId === "science.molecule") && (
                <input
                  disabled={busy}
                  className={input}
                  key={p.mapping?.path ?? p.column ?? ""}
                  onChange={() => setDirty(true)}
                  defaultValue={p.mapping?.path ?? p.column}
                  placeholder={t(p.viewerId === "science.table" ? "science.column" : "science.map")}
                  aria-label={t(p.viewerId === "science.table" ? "science.column" : "science.map")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    if (value === (p.mapping?.path ?? p.column ?? "")) return;
                    update(
                      p.viewerId === "science.table"
                        ? {
                            column: value || undefined,
                            anchorSha256: undefined,
                            tableSha256: undefined,
                          }
                        : { mapping: value ? { path: value, binding: "live" } : undefined },
                      e.currentTarget,
                    );
                  }}
                />
              )}
              {p.viewerId === "science.table" && p.column && (
                <input
                  key={p.anchorSha256 ?? "anchor"}
                  disabled={busy}
                  className={input}
                  defaultValue={p.anchorSha256}
                  title={t("science.manual")}
                  placeholder={t("science.anchor")}
                  aria-label={t("science.anchor")}
                  onChange={() => setDirty(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  onBlur={(e) => {
                    const hash = e.target.value.trim().toLowerCase();
                    if (hash === (p.anchorSha256 ?? "")) return;
                    const tableSha256 = seen.get(
                      p.id +
                        sourceUrl(
                          cwd,
                          copyFrom?.id ?? id,
                          p.source,
                          copyFrom?.revision ?? revision,
                        ),
                    )?.hash;
                    if (hash && !tableSha256) {
                      e.currentTarget.value = e.currentTarget.defaultValue;
                      setError(t("science.pending", { path: p.source.path }));
                      return;
                    }
                    update(
                      {
                        anchorSha256: hash || undefined,
                        tableSha256: hash ? tableSha256 : undefined,
                      },
                      e.currentTarget,
                    );
                  }}
                />
              )}
              <div className="min-h-0 flex-1 overflow-auto">
                <PanelView
                  key={refreshKey}
                  hidden={hidden || pageHidden || !inspectorVisible}
                  seen={seen}
                  cwd={cwd}
                  board={copyFrom?.id ?? id}
                  revision={copyFrom?.revision ?? revision}
                  busy={busy}
                  onTableMismatch={onTableMismatch}
                  panel={p}
                  hub={hub}
                />
              </div>
            </section>
          );
        })}
        {!busy && cols === 2 && (
          <Divider
            x
            ratio={spec.splitX ?? 0.5}
            change={(splitX) => edit({ splitX })}
            half={
              visible === 3 && template !== "grid-2x2" && template === "main-top-2"
                ? (spec.splitY ?? 0.5)
                : 0
            }
          />
        )}
        {!busy && count === 2 && (
          <Divider
            ratio={spec.splitY ?? 0.5}
            change={(splitY) => edit({ splitY })}
            half={
              visible === 3 && template !== "grid-2x2" && template !== "main-top-2"
                ? (spec.splitX ?? 0.5)
                : 0
            }
          />
        )}
      </div>
    </div>
  );
}

function Divider({
  x = false,
  ratio,
  change,
  half,
}: {
  x?: boolean;
  ratio: number;
  change: (r: number) => void;
  half: number;
}) {
  const clamp = (r: number) => Math.max(0.2, Math.min(0.8, r));
  const pos = "calc(" + ratio * 100 + "% - 4px)";
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={x ? "vertical" : "horizontal"}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={20}
      aria-valuemax={80}
      className="absolute z-10 touch-none hover:bg-blue-500/20 focus-visible:bg-blue-500/30"
      style={
        x
          ? { cursor: "col-resize", left: pos, top: half * 100 + "%", bottom: 0, width: 8 }
          : { cursor: "row-resize", top: pos, left: half * 100 + "%", right: 0, height: 8 }
      }
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const box = e.currentTarget.parentElement!.getBoundingClientRect();
        change(clamp(x ? (e.clientX - box.left) / box.width : (e.clientY - box.top) / box.height));
      }}
      onDoubleClick={() => change(0.5)}
      onKeyDown={(e) => {
        const keys = x ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
        if (keys.includes(e.key)) {
          e.preventDefault();
          change(clamp(ratio + (e.key === keys[0] ? -0.05 : 0.05)));
        }
      }}
    />
  );
}
