import { useId, useMemo, useState, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import type { TurnArtifactItem } from "../../types/thread";
import { formatBibliographyForDisplay, withReferences, type CitationNumbering, type CitationReferenceDetail } from "../../lib/citations";
import { useCitationCwd, useCitationEvidence, type CitationEvidence, type CitationEvidenceSet } from "../../lib/citations/citation-evidence";
import { MessageActions, type MessageQuoteTarget } from "./MessageActions";
import { ReferenceList } from "./CitationReferences";
import { BibliographyProvider } from "../markdown-viewer/CitationNumbering";
import { MarkdownViewer, type CodeRunner } from "../markdown-viewer/MarkdownViewer";
import type { PublishedReference } from "../../lib/artifacts/artifact-versions";
import { ArtifactMiniCard, latestArtifactVersions, useReferencedArtifacts } from "./TurnArtifactStrip";

type Category = "references" | "generated" | "files";
interface FooterProps {
  artifacts: TurnArtifactItem[];
  cwd?: string;
  text: string;
  probeText: string;
  numbering: CitationNumbering;
  bibliography?: string;
  bibliographyKeys?: ReadonlySet<string>;
  codeRunner?: CodeRunner;
  pinnedReferences?: ReadonlyMap<string, PublishedReference>;
  streaming: boolean;
  actionText?: string;
  timestamp?: string;
  quote?: MessageQuoteTarget;
}

export function TurnFooter(props: FooterProps) {
  return props.numbering.sources.length || props.bibliographyKeys?.size ? <CitedFooter {...props} /> : <FooterContent {...props} />;
}

function CitedFooter(props: FooterProps) {
  const cwd = useCitationCwd();
  const snapshot = useCitationEvidence(cwd, props.text, props.streaming);
  return <FooterContent {...props} snapshot={snapshot} />;
}

/** The bibliographic part of one source, taken from whatever the snapshot
 *  returned. A field nobody looked up stays absent, so a reference list omits it
 *  instead of printing a placeholder. */
function referenceDetail(evidence: CitationEvidence | undefined): CitationReferenceDetail {
  return { title: evidence?.title ?? null, authors: evidence?.authors ?? null, year: evidence?.year ?? null, venue: evidence?.journal ?? null, volume: evidence?.volume ?? null, issue: evidence?.issue ?? null, pages: evidence?.pages ?? null };
}

function EvidenceSummary({ numbering, bibliographyKeys, snapshot }: { numbering: CitationNumbering; bibliographyKeys?: ReadonlySet<string>; snapshot: CitationEvidenceSet }) {
  const { t } = useTranslation();
  const counts = new Map<string, number>();
  const add = (label: string) => counts.set(label, (counts.get(label) ?? 0) + 1);
  const keys = new Set(bibliographyKeys);
  for (const source of numbering.sources) keys.add(`${source.kind}:${source.requested_ids[0]}`);
  for (const key of snapshot.bySource.keys()) keys.add(key);
  for (const key of keys) {
    const row = snapshot.bySource.get(key);
    if (row?.retraction === "retracted") add(t("conversation.citationState.retracted"));
    if (row?.bibliographic === "mismatch") add(t("conversation.citationState.mismatch"));
    if (row?.version === "unconfirmed") add(t("conversation.versionWarning"));
    if (row?.status === "error" || row?.status === "not_found") add(t(`conversation.citationState.${row.status}`));
    if (row?.status === "unchecked" || (!row && !snapshot.loading && !snapshot.failed)) add(t("conversation.citationState.unverified"));
  }
  return <div role="status" className="flex flex-wrap gap-x-3 text-warn-text empty:hidden">
    {snapshot.loading && <span className="text-muted">{t("conversation.loadingSessions")}</span>}
    {snapshot.failed && <span>{t("conversation.citationState.error")}</span>}
    {[...counts].map(([label, count]) => <span key={label} className={label === t("conversation.citationState.unverified") ? "text-muted" : undefined}>{label} · {count}</span>)}
    {snapshot.unprocessed.length > 0 && <span>{t("conversation.citationTooMany", { count: snapshot.unprocessed.length })}</span>}
  </div>;
}

function FooterContent({ artifacts, cwd, text, probeText, numbering, snapshot, bibliography, bibliographyKeys, codeRunner, pinnedReferences, streaming, actionText, timestamp, quote }: FooterProps & { snapshot?: CitationEvidenceSet }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Category>();
  const id = useId();
  // A verification may fail after the reader has already closed its panel.
  const [errors, setErrors] = useState(new Map<number, string>());
  function reportFailure(number: number, reason: string) {
    setErrors(previous => {
      if (!reason && !previous.has(number)) return previous;
      const next = new Map(previous);
      if (reason) next.set(number, reason);
      else next.delete(number);
      return next;
    });
  }
  const additionalReferences = useMemo(() => bibliographyKeys ? {
    sources: numbering.sources.filter(source => !bibliographyKeys.has(`${source.kind}:${source.requested_ids[0]}`)),
  } : numbering, [bibliographyKeys, numbering]);
  const bibliographyText = useMemo(() => open === "references" && bibliography
    ? formatBibliographyForDisplay(bibliography, numbering) : "", [open, bibliography, numbering]);
  const generated = useMemo(() => latestArtifactVersions(artifacts), [artifacts]);
  const failedArtifacts = generated.filter(item => item.state === "failed").length;
  const files = useReferencedArtifacts(probeText, cwd, artifacts.map(item => item.path));
  const copyText = useMemo(() => {
    if (!actionText) return "";
    const details = new Map(numbering.sources.map(source => [source.number, referenceDetail(snapshot?.bySource.get(`${source.kind}:${source.requested_ids[0]}`))]));
    return withReferences(text, { numbering, heading: t("conversation.references"), details });
  }, [actionText, text, numbering, snapshot, t]);

  function toggle(category: Category, label: string) {
    const active = open === category;
    return <button type="button" id={`${id}-${category}`} aria-expanded={active} aria-controls={active ? id : undefined}
      className="flex min-h-8 items-center gap-1 rounded-small px-1 font-medium hover:bg-surface-2 aria-expanded:text-accent"
      onClick={() => setOpen(active ? undefined : category)}>
      {label}<ChevronDown size={14} aria-hidden className={active ? "rotate-180" : undefined} />
    </button>;
  }

  const expanded = open === "generated";
  // Only mount previews that fit. Hidden snippet cards would still fetch file contents.
  const row = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(typeof ResizeObserver === "undefined" ? 3 : 1);
  useLayoutEffect(() => {
    const element = row.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const resize = () => setCapacity(element.clientWidth ? Math.max(1, Math.min(3, Math.floor(element.clientWidth / 136))) : 3);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [generated.length]);
  const cards = expanded ? generated : generated.slice(0, capacity);
  const card = (item: TurnArtifactItem) => <ArtifactMiniCard key={item.artifactId ?? item.path} item={item} cwd={cwd} />;
  if (!generated.length && !snapshot && !bibliography && !files.items.length && !files.loading && !files.failed && !copyText) return null;
  return <div className="group/message turn-footer mt-3 min-w-0 text-muted" onKeyDown={event => {
    if (open && event.key === "Escape" && !event.defaultPrevented && event.currentTarget.contains(event.target as Node)) {
      event.stopPropagation();
      document.getElementById(`${id}-${open}`)?.focus();
      setOpen(undefined);
    }
  }}>
    {errors.size > 0 && <div role="alert" className="max-h-24 overflow-auto text-error-text [overflow-wrap:anywhere]" tabIndex={0}>
      {[...errors].map(([number, reason]) => <p key={number}>[{number}] {t("conversation.citationVerifyFailed", { reason })}</p>)}
    </div>}
    {snapshot && <EvidenceSummary numbering={numbering} bibliographyKeys={bibliographyKeys} snapshot={snapshot} />}
    {failedArtifacts > 0 && <div role="status" className="text-error-text">
      {t("conversation.failedArtifacts", { count: failedArtifacts })}
    </div>}
    {files.loading && <div role="status">{t("conversation.probingFiles")}</div>}
    {!!files.failed && <div role="status" className="text-warn-text">{t("conversation.unconfirmedFiles", { count: files.failed })}</div>}
    {files.truncated && <div className="text-warn-text">{t("conversation.fileProbeLimit")}</div>}
    {!!cards.length && <div ref={row} role="group" aria-labelledby={`${id}-generated`} id={expanded ? id : undefined} tabIndex={expanded ? 0 : undefined}
      className={expanded ? "turn-resource-panel flex flex-wrap gap-2" : "turn-preview flex gap-2 p-1"}>{cards.map(card)}</div>}
    <div className="flex flex-wrap items-center gap-x-2">
      {(bibliography || snapshot) && toggle("references", bibliography ? t("conversation.references") : `${t("conversation.references")} (${numbering.sources.length})`)}
      {!!generated.length && toggle("generated", t("conversation.generatedFilesLabel", { count: generated.length }))}
      {!!files.items.length && toggle("files", t("conversation.referencedFilesLabel", { count: files.items.length }))}
      {copyText && <div className="min-h-8 content-center first:mr-auto not-first:ml-auto"><MessageActions text={copyText} timestamp={timestamp} quote={quote} /></div>}
    </div>
    {open === "references" && (bibliography || snapshot) && <div id={id} tabIndex={0} className="turn-resource-panel">
      {bibliographyText && <BibliographyProvider numbering={numbering} snapshot={snapshot}>
        <MarkdownViewer codeRunner={codeRunner} codeChrome={false} pinnedReferences={pinnedReferences} mode={streaming ? "streaming" : "final"}>{bibliographyText}</MarkdownViewer>
      </BibliographyProvider>}
      {snapshot && <ReferenceList numbering={additionalReferences} snapshot={snapshot} onFailure={reportFailure} />}
    </div>}
    {open === "files" && !!files.items.length && <div id={id} tabIndex={0} className="turn-resource-panel flex flex-wrap gap-2">{files.items.map(card)}</div>}
  </div>;
}
