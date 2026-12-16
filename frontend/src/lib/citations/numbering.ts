import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { identifierFromUrl, scanCitations, type Citation } from "./citations";

/** One cited source inside one document version, carrying the number that
 *  version gives it. Numbering is presentation, not identity: `id` stays the
 *  version-less source key, and every spelling the document used is kept so a
 *  reader can see which arXiv version was cited. */
export interface CitationSource {
  /** 1-based, in first-citation order. */
  number: number;
  kind: Citation["kind"];
  id: string;
  /** Distinct spellings of this source in the document, first-seen order. */
  requested_ids: string[];
  /** First arXiv version cited, digits only, or null. */
  requested_version: string | null;
  /** Resolver for the first cited spelling. */
  url: string;
}

export interface CitationNumbering { sources: CitationSource[] }

/** An entry's bibliographic part, when it is known. Fields a caller does not
 *  know stay absent rather than being guessed. */
export interface CitationReferenceDetail {
  title?: string | null;
  authors?: readonly string[] | null;
  year?: string | null;
  venue?: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  url?: string | null;
}

export interface ReferenceOptions {
  /** Existing body numbering for this exact Markdown revision. */
  numbering?: CitationNumbering;
  /** Heading for the list. Defaults to `References`. */
  heading?: string;
  details?: ReadonlyMap<number, CitationReferenceDetail>;
}

/** A heading that starts a reference list. Both the English and the Chinese
 *  headings are recognised, because an answer written in Chinese uses the
 *  second and a rule that only knew the first appended a duplicate list. */
const REFERENCE_TITLE = /^(?:references|bibliography|works cited|参考文献|引用文献|参考书目)\s*[:：]?$/i;
const REFERENCE_WORD = /references|bibliography|works cited|参考文献|引用文献|参考书目/i;
const referenceParser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const LIST_MARKER = /^(?:\d{1,9}[.)]|[-+*])[ \t]+/;
const TEXT_MARKER = /^(?:\[\d{1,9}\]|\d{1,9}、|•)[ \t]+/;

export interface ReferenceSection {
  /** Offset of the heading line. */
  start: number;
  /** Offset where the section stops: the next heading of the same or a higher
   *  level, or the end of the document. */
  end: number;
  level: number;
}

/** Only top-level Markdown headings can open or close a bibliography. */
export function referenceSections(markdown: string): ReferenceSection[] {
  if (!REFERENCE_WORD.test(markdown)) return [];
  const sections: ReferenceSection[] = [];
  for (const node of referenceParser.parse(markdown).children) {
    if (node.type !== "heading" || node.position?.start.offset === undefined) continue;
    const start = node.position.start.offset - node.position.start.column + 1;
    const previous = sections.at(-1);
    if (previous?.end === markdown.length) {
      if (node.depth > previous.level) continue;
      previous.end = start;
    }
    if (node.children.length !== 1 || node.children[0]?.type !== "text") continue;
    if (REFERENCE_TITLE.test(node.children[0].value.trim())) {
      sections.push({ start, end: markdown.length, level: node.depth });
    }
  }
  return sections;
}

type ReferenceNode = {
  type: string;
  url?: string;
  children?: readonly ReferenceNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

function walkReferenceNodes(node: ReferenceNode, visit: (node: ReferenceNode) => void) {
  visit(node);
  node.children?.forEach(child => walkReferenceNodes(child, visit));
}

export function splitReferenceSections(markdown: string, sections: ReferenceSection[]) {
  if (!sections.length) return { body: markdown, bibliography: "", bibliographyKeys: new Set<string>() };
  const bibliographyKeys = new Set<string>();
  const bibliography = sections.map(({ start, end }) => markdown.slice(start, end)).join("\n\n");
  for (const source of scanCitations(bibliography)) bibliographyKeys.add(`${source.kind}:${source.requested_id}`);
  const definitions: string[] = [];
  walkReferenceNodes(referenceParser.parse(markdown), node => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (node.type === "definition") definitions.push(markdown.slice(start, end));
    if (node.type === "link" && node.url && withinReferenceList(start, sections)) {
      const source = identifierFromUrl(node.url);
      if (source) bibliographyKeys.add(`${source.kind}:${source.requested_id}`);
    }
  });
  // Keep Markdown link definitions available on both sides of the split,
  // including definitions used across the boundary.
  const prefix = definitions.length ? definitions.join("\n") + "\n\n" : "";
  const body = sections.map(({ start }, index) => markdown.slice(sections[index - 1]?.end ?? 0, start))
    .concat(markdown.slice(sections.at(-1)!.end)).join("");
  return { body: body.trim() ? prefix + body : "", bibliography: prefix + bibliography, bibliographyKeys };
}

function blankReferenceSection(markdown: string, sections: ReferenceSection[]): string {
  const chars = markdown.split("");
  for (const section of sections) {
    for (let index = section.start; index < section.end; index += 1) if (chars[index] !== "\n") chars[index] = " ";
  }
  return chars.join("");
}

function numberFor(numbering: CitationNumbering, kind: Citation["kind"], requestedId: string): number | null {
  return numbering.sources.find((source) => source.kind === kind && source.requested_ids.includes(requestedId))?.number ?? null;
}

/** Number the citations of one document version. The same source cited twice
 *  keeps one number, because the order is decided by where a source first
 *  appears and by nothing else. Two versions of one answer produce their own
 *  numbering from their own text, so a regenerated answer can never inherit
 *  the previous answer's numbers. */
export function numberCitations(markdown: string, sections = referenceSections(markdown)): CitationNumbering {
  const body = sections.length ? blankReferenceSection(markdown, sections) : markdown;
  const bySource = new Map<string, CitationSource>();
  for (const occurrence of scanCitations(body)) {
    const key = `${occurrence.kind}:${occurrence.requested_id}`;
    const existing = bySource.get(key);
    if (!existing) {
      bySource.set(key, { number: bySource.size + 1, kind: occurrence.kind, id: occurrence.id, requested_ids: [occurrence.requested_id], requested_version: occurrence.requested_version, url: occurrence.url });
      continue;
    }
    if (!existing.requested_ids.includes(occurrence.requested_id)) existing.requested_ids.push(occurrence.requested_id);
    existing.requested_version ??= occurrence.requested_version;
  }
  return { sources: [...bySource.values()] };
}

export function citationNumberOf(numbering: CitationNumbering, kind: Citation["kind"], id: string): number | null {
  return numbering.sources.find((source) => source.kind === kind && (source.id === id || source.requested_ids.includes(id)))?.number ?? null;
}

/** Resolve the number for a `kind:requestedId` key, the form the renderer and
 *  the evidence lookup carry, so a body marker and the reference list can never
 *  disagree about which source they mean. An arXiv key carries the version the
 *  answer cited, so v1 and v2 resolve to their own numbers. */
export function citationNumberForKey(numbering: CitationNumbering, key: string): number | null {
  const separator = key.indexOf(":");
  if (separator === -1) return null;
  const kind = key.slice(0, separator);
  const requestedId = key.slice(separator + 1);
  return numbering.sources.find((source) => source.kind === kind && (source.requested_ids.includes(requestedId) || source.id === requestedId))?.number ?? null;
}

function authorLine(authors: readonly string[] | null | undefined): string | null {
  if (!authors?.length) return null;
  return authors.length > 3 ? `${authors.slice(0, 3).join(", ")}, et al.` : authors.join(", ");
}

function referenceLine(source: CitationSource, detail: CitationReferenceDetail | undefined): string {
  const author = authorLine(detail?.authors);
  const year = detail?.year ? `(${detail.year})` : null;
  const head = [author, year].filter(Boolean).join(" ");
  const volume = detail?.volume ? [`${detail.volume}${detail.issue ? `(${detail.issue})` : ""}`, detail.pages].filter(Boolean).join(": ") : detail?.pages ?? null;
  const body = [head || null, detail?.title ?? null, detail?.venue ?? null, volume].filter(Boolean).join(". ");
  const link = detail?.url ?? source.url;
  return `[${source.number}] ${body ? `${body}. ` : ""}${source.requested_ids.join(", ")} — ${link}`;
}

/** The numbered reference list as plain text, for a copied answer and for a
 *  generated report file. A field nobody looked up is left out; the entry then
 *  falls back to the identifier and its resolver instead of a made-up title. */
export function referencesText(numbering: CitationNumbering, options: ReferenceOptions = {}): string {
  const heading = options.heading ?? "References";
  const lines = numbering.sources.map((source) => referenceLine(source, options.details?.get(source.number)));
  return [`## ${heading}`, ...lines].join("\n");
}

/** Where a marker goes: after the identifier, and after a closing bracket or
 *  CJK closer that wraps it, so `(10.1000/alpha)` reads `(10.1000/alpha)[1]`. */
const CLOSER = /[)\]}\u300d\u300f\u3011\uff09\uff3d\u201d]/;

function markerOffset(body: string, end: number): number {
  let at = end;
  while (at < body.length && CLOSER.test(body[at]!)) at += 1;
  return at;
}

function withinReferenceList(at: number, sections: ReferenceSection[]): boolean {
  return sections.some((section) => at >= section.start && at < section.end);
}

/** Body markers plus the reference list, so what a reader copies or opens
 *  from disk carries the same numbering as the screen. A marker is inserted
 *  only where it is missing, so a document that already carries one does not
 *  grow a second. Every existing character stays where it was: an entry the
 *  answer wrote keeps its authors, title and year, and a section printed after
 *  the list survives. */
export function withReferences(markdown: string, options: ReferenceOptions = {}): string {
  const numbering = options.numbering ?? numberCitations(markdown);
  if (!numbering.sources.length) return markdown;
  const sections = referenceSections(markdown);
  const insertions = scanCitations(markdown).flatMap((occurrence) => {
    if (withinReferenceList(occurrence.start, sections)) return [];
    const number = numberFor(numbering, occurrence.kind, occurrence.requested_id);
    if (number === null) return [];
    const at = markerOffset(markdown, occurrence.end);
    return markdown.startsWith(`[${number}]`, at) ? [] : [{ at, marker: `[${number}]` }];
  });
  let out = markdown;
  for (const { at, marker } of insertions.sort((left, right) => right.at - left.at)) out = `${out.slice(0, at)}${marker}${out.slice(at)}`;
  const shifted = referenceSections(out);
  return shifted.length ? rewriteReferenceLists(out, shifted, numbering, options) : `${out.trimEnd()}\n\n${referencesText(numbering, options)}\n`;
}

interface ReferenceEntry {
  start: number;
  end: number;
  number: number;
  listItem: boolean;
}

/** Locate the prefixes the model wrote. The same entries drive the panel and
 *  copied Markdown, including items with a DOI on a continuation line. */
export function bibliographyEntries(markdown: string, numbering: CitationNumbering): ReferenceEntry[] {
  if (!numbering.sources.length) return [];
  const entries: ReferenceEntry[] = [];

  function matchEntry(start: number, text: string, marker: RegExp, listItem: boolean, content: ReferenceNode) {
    const prefix = marker.exec(text)?.[0];
    if (!prefix) return;
    let source: Pick<Citation, "kind" | "requested_id"> | undefined = scanCitations(text.slice(prefix.length))[0];
    if (!source) {
      const end = start + text.length;
      walkReferenceNodes(content, node => {
        const at = node.position?.start.offset;
        if (!source && node.type === "link" && node.url && at !== undefined && at >= start && at < end) {
          source = identifierFromUrl(node.url) ?? undefined;
        }
      });
    }
    if (!source) return;
    const number = numberFor(numbering, source.kind, source.requested_id);
    if (number !== null) entries.push({ start, end: start + prefix.length, number, listItem });
  }

  walkReferenceNodes(referenceParser.parse(markdown), node => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (node.type === "listItem") {
      const first = node.children?.[0];
      const contentEnd = first?.type === "paragraph" ? first.position?.end.offset : undefined;
      if (contentEnd !== undefined && first) matchEntry(start, markdown.slice(start, contentEnd), LIST_MARKER, true, first);
    } else if (node.type === "paragraph") {
      for (const line of markdown.slice(start, end).matchAll(/[^\r\n]+/g)) {
        matchEntry(start + line.index, line[0], TEXT_MARKER, false, node);
      }
    }
  });
  return entries;
}

function replaceEntryMarkers(markdown: string, entries: ReferenceEntry[], marker: (number: number) => string): string {
  let output = markdown;
  for (const entry of [...entries].sort((left, right) => right.start - left.start)) {
    output = output.slice(0, entry.start) + marker(entry.number) + output.slice(entry.end);
  }
  return output;
}

function referencesWithoutEntryNumbers(numbering: CitationNumbering, entries: readonly ReferenceEntry[]): CitationSource[] {
  const covered = new Set(entries.map(entry => entry.number));
  return numbering.sources.filter(source => !covered.has(source.number));
}

/** Only entries with a rendered primary number cover a body citation. A source
 *  mentioned in an unnumbered paragraph or alongside the primary source still
 *  needs its numbered row. */
export function formatBibliographyForDisplay(markdown: string, numbering: CitationNumbering) {
  const entries = bibliographyEntries(markdown, numbering);
  return {
    // Encode literal brackets so the Markdown math pass leaves them alone.
    text: replaceEntryMarkers(markdown, entries.filter(entry => !entry.listItem), number => `&#91;${number}&#93; `),
    additionalReferences: { sources: referencesWithoutEntryNumbers(numbering, entries) },
  };
}

/** Keep unmatched entries and supply the remaining body numbers in one list
 *  after the last bibliography section. */
function rewriteReferenceLists(markdown: string, sections: ReferenceSection[], numbering: CitationNumbering, options: ReferenceOptions): string {
  const lists = sections.map(section => {
    const text = markdown.slice(section.start, section.end);
    return { text, entries: bibliographyEntries(text, numbering) };
  });
  const rewritten = lists.map(({ text, entries }) => replaceEntryMarkers(text, entries, number => `[${number}] `));
  const missing = referencesWithoutEntryNumbers(numbering, lists.flatMap(list => list.entries));
  if (missing.length) {
    const index = rewritten.length - 1;
    const appended = missing.map(source => referenceLine(source, options.details?.get(source.number))).join("\n");
    rewritten[index] = `${rewritten[index]!.trimEnd()}\n${appended}${sections[index]!.end < markdown.length ? "\n\n" : ""}`;
  }
  let output = markdown;
  for (let index = sections.length - 1; index >= 0; index -= 1) {
    const { start, end } = sections[index]!;
    output = output.slice(0, start) + rewritten[index] + output.slice(end);
  }
  return output;
}
