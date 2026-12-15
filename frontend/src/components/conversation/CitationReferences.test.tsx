import { renderBlocks } from "./ConversationBlocks";
import { TurnFooter } from "./TurnFooter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { useRuntimeStore } from "../../lib/agent-runtime";
import { numberCitations } from "../../lib/citations";
import { CitationReferences } from "./CitationReferences";

const text = "The method is described in the reference entry.\n\nReferences\n\n1. He, K. (2016). Deep residual learning for image recognition. CVPR. 10.1038/x";
/** A project that is not the directory the server runs in. */
const cwd = "/Users/someone/other-project";
const SNAPSHOT_URL = "/api/citations/snapshot?cwd=%2FUsers%2Fsomeone%2Fother-project";

const referenceEntry = "He, K. (2016). Deep residual learning for image recognition. CVPR.";

function snapshot(status: "found" | "unchecked") {
  return {
    citations: [{
      kind: "doi", id: "10.1038/x", status, title: "Attention Is All You Need", authors: ["Ashish Vaswani"],
      journal: null, year: "2017", abstract: null, oa_url: null, retraction: "clear", retraction_note: null, retraction_url: null,
      checked_providers: status === "found" ? ["crossref"] : [], error: null, status_note: null,
      bibliographic: status === "found" ? "mismatch" : "not_compared", bibliographic_note: status === "found" ? referenceEntry : null,
      version: "not_applicable", requested_version: null, record_version: null, verified_at: status === "found" ? "2026-10-27T09:00:00.000Z" : "",
    }],
    unprocessed: [],
  };
}

/** Answers the settings read and then walks the snapshot answers in order,
 *  repeating the last one, so a poll sees the background verification land. */
function stubFetch(snapshots: unknown[], autoVerify = false): string[] {
  const calls: string[] = [];
  let index = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    const body = url.startsWith("/api/settings/config") ? { ok: true, citation_auto_verify: autoVerify } : snapshots[Math.min(index++, snapshots.length - 1)];
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
  return calls;
}

const snapshotCalls = (calls: string[]) => calls.filter((url) => url.startsWith("/api/citations/snapshot")).length;

function renderReferences() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CitationReferences numbering={numberCitations(text)} text={text} />
    </QueryClientProvider>,
  );
}

beforeAll(async () => { await i18n.changeLanguage("en"); });
beforeEach(() => { useRuntimeStore.setState({ cwd }); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("shows a reference entry that contradicts the record and reads it for this workspace", async () => {
  const calls = stubFetch([snapshot("found")]);
  renderReferences();

  expect(await screen.findByLabelText("Bibliographic mismatch")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("link").getAttribute("title")).toContain("Deep residual learning"));
  expect(calls).toContain(SNAPSHOT_URL);
});

it("numbers the reference list with the same numbers the body shows", async () => {
  stubFetch([snapshot("found")]);
  renderReferences();
  expect(await screen.findByText("[1]")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "10.1038/x" })).toBeInTheDocument();
});

it("checks one named source on its own, without touching the others", async () => {
  const calls = stubFetch([snapshot("found")]);
  renderReferences();
  fireEvent.click(await screen.findByRole("button", { name: "Check again" }));
  await waitFor(() => expect(calls.some((url) => url.startsWith("/api/citations/verify"))).toBe(true));
});

it("polls while a source is unchecked and stops once the background verification lands", async () => {
  vi.useFakeTimers();
  const calls = stubFetch([snapshot("unchecked"), snapshot("found")], true);
  renderReferences();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(snapshotCalls(calls)).toBe(1);

  // The settled turn's verification lands between two polls.
  await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
  expect(snapshotCalls(calls)).toBe(2);
  // React Query batches the completed fetch onto a timer of its own, so one
  // more tick is needed before the row reads the new evidence.
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByLabelText("Bibliographic mismatch")).toBeInTheDocument();

  const settled = snapshotCalls(calls);
  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(snapshotCalls(calls)).toBe(settled);
});

it("does not poll while the automatic verification switch is off", async () => {
  vi.useFakeTimers();
  const calls = stubFetch([snapshot("unchecked")]);
  renderReferences();
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(snapshotCalls(calls)).toBe(1);

  await act(async () => { await vi.advanceTimersByTimeAsync(600_000); });
  expect(snapshotCalls(calls)).toBe(1);
});

it("keeps two cited arXiv versions of one paper apart instead of letting one row win", async () => {
  const arxivText = "Preprints in arXiv:2401.12345v1 and arXiv:2401.12345v2.";
  const row = { kind: "arxiv", id: "2401.12345", authors: [], journal: null, year: null, volume: null, issue: null, pages: null, abstract: null, oa_url: null, retraction: "unknown", retraction_note: null, retraction_url: null, error: null, status_note: null, bibliographic: "not_compared", bibliographic_note: null, version: "confirmed", requested_version: null, record_version: null, verified_at: "2026-10-27T09:00:00.000Z" };
  const rows = [
    { ...row, requested_id: "2401.12345v1", status: "found", title: "The v1 record", checked_providers: ["arxiv"] },
    { ...row, requested_id: "2401.12345v2", status: "not_found", title: null, checked_providers: ["arxiv"] },
  ];
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const body = url.startsWith("/api/settings/config") ? { ok: true } : { citations: rows, unprocessed: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CitationReferences numbering={numberCitations(arxivText)} text={arxivText} />
    </QueryClientProvider>,
  );

  expect(await screen.findByText("The v1 record")).toBeInTheDocument();
  expect(screen.getByLabelText("Not in the queried source")).toBeInTheDocument();
});

it("keeps warnings and full copy live while only one resource list can be open", async () => {
  const data = snapshot("found");
  data.citations[0]!.retraction = "retracted";
  stubFetch([data]);
  const writeText = vi.fn(async () => undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  const answer = Array.from({ length: 100 }, (_, i) => i ? `10.1038/paper${i}` : "10.1038/x").join(" ");
  render(<QueryClientProvider client={new QueryClient()}>
    <TurnFooter artifacts={[{ path: "out.pdf", kind: "file", mime: "application/pdf", size: 10 }]}
      text={answer} numbering={numberCitations(answer)} streaming={false} probeText="" actionText={answer} />
  </QueryClientProvider>);
  expect(await screen.findByText(/Retraction notice found · 1/)).toBeVisible();
  expect(screen.queryByRole("list")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Copy" }));
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Attention Is All You Need"));
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining("[100]"));
  const references = screen.getByRole("button", { name: /References \(100\)/ });
  fireEvent.click(references);
  expect(screen.getAllByRole("listitem")).toHaveLength(100);
  fireEvent.click(screen.getByRole("button", { name: "GENERATED · 1" }));
  expect(references).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("list")).toBeNull();
  expect(screen.getByText(/Bibliographic mismatch · 1/)).toBeVisible();
  Reflect.deleteProperty(navigator, "clipboard");
});

it("reports a manual verification failure even if its list closed before the response", async () => {
  let finish!: () => void;
  const pending = new Promise<Response>(resolve => {
    finish = () => resolve(new Response(JSON.stringify({ error: "offline" }), { status: 503 }));
  });
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
    if (String(input).startsWith("/api/citations/verify")) return pending;
    return Response.json(snapshot("found"));
  }));
  render(<QueryClientProvider client={new QueryClient()}>
    <TurnFooter artifacts={[]} text={text} numbering={numberCitations(text)} streaming={false} probeText="" />
  </QueryClientProvider>);
  const references = screen.getByRole("button", { name: "References (1)" });
  fireEvent.click(references);
  fireEvent.click(await screen.findByRole("button", { name: "Check again" }));
  fireEvent.click(references);
  finish();
  expect(await screen.findByRole("alert")).toHaveTextContent("[1] The check failed");
  expect(screen.queryByRole("list")).toBeNull();
});


it.each([false, true])("shows a bibliography-only retraction while collapsed (body citations: %s)", async (withBodyCitation) => {
  const data = snapshot("found");
  const gamma = {
    ...data.citations[0]!,
    id: "10.1000/gamma", title: "Gamma record", retraction: "retracted",
  };
  const alpha = { ...data.citations[0]!, id: "10.1000/alpha", bibliographic: "match" };
  const answer = [
    withBodyCitation ? "Read 10.1000/alpha." : "See the bibliography.",
    "",
    "## References",
    "1. Gamma entry. 10.1000/gamma",
    ...(withBodyCitation ? ["2. Alpha entry. 10.1000/alpha"] : []),
  ].join("\n");
  const verify = vi.fn();
  const snapshotRead = vi.fn();
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/citations/snapshot")) {
      snapshotRead(JSON.parse(String(init?.body)));
      return Response.json({ citations: withBodyCitation ? [alpha, gamma] : [gamma], unprocessed: [] });
    }
    if (url.startsWith("/api/citations/verify")) {
      verify(JSON.parse(String(init?.body)));
      return Response.json({ citations: [gamma] });
    }
    return Response.json({ ok: true });
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {renderBlocks([{ kind: "agent", id: "answer", parts: [{ id: "text", text: answer }] }], { cwd, sessionId: "session" })}
  </QueryClientProvider>);

  const toggle = screen.getByRole("button", { name: "References" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByText(/Gamma entry/)).toBeNull();
  expect(await screen.findByText("Retraction notice found · 1")).toBeVisible();
  expect(screen.getByText("Bibliographic mismatch · 1")).toBeVisible();
  expect(snapshotRead).toHaveBeenCalledWith({ text: answer });

  fireEvent.click(toggle);
  expect(screen.queryByRole("button", { name: /References \[\d+\]/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Source details · 10.1000/gamma" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Gamma record");
  fireEvent.click(screen.getByText("Source details", { selector: "summary" }));
  expect(screen.getByText(/The reference entry in the answer does not match/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  await waitFor(() => expect(verify).toHaveBeenCalledWith({ ids: ["doi:10.1000/gamma"], refresh: true }));
});
