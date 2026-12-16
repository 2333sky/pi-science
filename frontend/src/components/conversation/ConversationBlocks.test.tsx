import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderBlocks, renderTurn } from "./ConversationBlocks";
import i18n from "../../i18n";
import type { CodeRunner } from "../markdown-viewer/MarkdownViewer";
import type { AgentMessageBlock, ThreadBlock, ToolCallBlock } from "../../types/thread";
import { buildTurnPresentations } from "../../lib/conversation/turn-presentation";
import { selectedTextWithin, useMessageQuoteStore } from "../../lib/conversation/message-quote";
import { useRuntimeStore } from "../../lib/agent-runtime";
import { RunnableCodeBlock } from "./RunnableCodeBlock";

const codeRunner: CodeRunner = { cwd: "proj", sessionId: "s1" };
const user = (id: string, text = id): ThreadBlock => ({ kind: "user", id, text, timestamp: new Date().toISOString() });
const agent = (id: string, text: string, partial = false): AgentMessageBlock => ({ kind: "agent", id, parts: [{ id: `${id}-p0`, text }], ...(partial ? { partial: true } : {}) });
const tool = (id: string, name: string, status: ToolCallBlock["status"] = "done", input?: Record<string, unknown>): ThreadBlock => ({ kind: "tool", id, callId: `${id}-call`, tool: name, status, input, output: "output" });

beforeAll(async () => { await i18n.changeLanguage("en"); });
beforeEach(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => undefined) } }); });
afterEach(() => { cleanup(); useRuntimeStore.setState({ thread: { blocks: [], index: {}, loaded: true } }); useMessageQuoteStore.setState({ quotes: {} }); window.getSelection()?.removeAllRanges(); Reflect.deleteProperty(navigator, "clipboard"); });

const selectRange = (start: Node, startOffset: number, end: Node, endOffset: number) => {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  fireEvent(document, new Event("selectionchange"));
};
const quoteMenu = () => screen.queryByRole("button", { name: "Quote selection" });

describe("turn-level conversation rendering", () => {
  it("keeps an optimistic prompt visible without a send-confirmation banner", () => {
    render(<>{renderBlocks([{ kind: "user", id: "u1", text: "status", deliveryStatus: "pending", client_message_id: "8fd824aa-51d3-4f63-839c-09e021b7970b" }], codeRunner)}</>);
    expect(screen.getByText("status")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offers a same-ID retry for a definitely rejected request", () => {
    render(<>{renderBlocks([{ kind: "user", id: "u1", text: "status", deliveryStatus: "rejected", client_message_id: "8fd824aa-51d3-4f63-839c-09e021b7970b" }], codeRunner)}</>);
    expect(screen.getByRole("button", { name: /Retry send/i })).toBeTruthy();
  });

  it("renders nothing for invalid input", () => {
    expect(renderBlocks(null as unknown as ThreadBlock[], codeRunner)).toBeNull();
    expect(renderBlocks({} as unknown as ThreadBlock[], codeRunner)).toBeNull();
  });

  it("folds intermediate narration across narration-separated tools once the turn settles", () => {
    render(<>{renderBlocks([
      user("u1", "check module"),
      agent("a1", "I will read the component."),
      tool("read", "read", "done", { path: "ConversationBlocks.tsx" }),
      agent("a2", "Now I will search events."),
      tool("grep", "grep", "done", { pattern: "tool.updated" }),
      agent("a3", "The final answer."),
    ], codeRunner)}</>);
    expect(screen.queryByText("I will read the component.")).not.toBeInTheDocument();
    expect(screen.queryByText("Now I will search events.")).not.toBeInTheDocument();
    expect(screen.getByText(/Complete|Encountered a problem|Stopped|Working/)).toBeInTheDocument();
    expect(screen.getByText("The final answer.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Complete|Encountered a problem|Stopped/ }));
    expect(screen.getByText("I will read the component.")).toBeInTheDocument();
    expect(screen.getByText("Now I will search events.")).toBeInTheDocument();
  });

  it("excludes interleaved todo tools from the turn activity", () => {
    render(<>{renderBlocks([user("u1"), agent("a1", "planning"), tool("read", "read"), tool("todo", "todo"), agent("a2", "searching"), tool("grep", "grep"), tool("todo-2", "todo"), agent("final", "done")], codeRunner)}</>);
    expect(screen.queryByText("planning")).not.toBeInTheDocument();
    expect(screen.queryByText("searching")).not.toBeInTheDocument();
    expect(screen.getByText(/Complete|Encountered a problem|Stopped|Working/)).toBeInTheDocument();
    expect(screen.queryByText(/todo/i)).not.toBeInTheDocument();
    expect(screen.getByText("done")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Complete|Encountered a problem|Stopped/ }));
    expect(screen.getByText("planning")).toBeInTheDocument();
    expect(screen.getByText("searching")).toBeInTheDocument();
    expect(screen.queryByText(/todo/i)).not.toBeInTheDocument();
  });

  it("shows process narration while tools are running", () => {
    const turn = buildTurnPresentations([user("u1"), agent("a1", "I will inspect it."), tool("read", "read", "running", { path: "event-fold.ts" })], { lastTurnLifecycle: "active" })[0];
    render(<>{renderTurn(turn, codeRunner)}</>);
    expect(screen.getByText("Working")).toBeInTheDocument();
    expect(screen.getByText("I will inspect it.")).toBeInTheDocument();
  });

  it("shows streaming answer prose before the turn lifecycle settles", () => {
    const turn = buildTurnPresentations([user("u1"), tool("read", "read"), agent("a1", "streaming answer", true)], { lastTurnLifecycle: "active" })[0];
    render(<>{renderTurn(turn, codeRunner)}</>);
    expect(screen.getByText("streaming answer")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Working")).toBeInTheDocument();
    cleanup();
    const settled = buildTurnPresentations([user("u1"), tool("read", "read"), agent("a1", "streaming answer")])[0];
    render(<>{renderTurn(settled, codeRunner)}</>);
    expect(screen.getByText("streaming answer")).toBeInTheDocument();
    expect(screen.getByText(/Complete|Encountered a problem|Stopped|Working/)).toBeInTheDocument();
    expect(screen.queryByText("Reading file")).not.toBeInTheDocument();
    expect(screen.queryByText("Complete", { ignore: ".sr-only" })).not.toBeInTheDocument();
  });

  it("preserves the answer DOM as the same streamed item completes", () => {
    const active = buildTurnPresentations([user("u1"), agent("a1", "Streaming answer", true)], { lastTurnLifecycle: "active" })[0];
    const settled = buildTurnPresentations([user("u1"), agent("a1", "Streaming answer")], { lastTurnLifecycle: "settled" })[0];
    const { rerender } = render(<>{renderTurn(active, codeRunner)}</>);
    const text = screen.getByText("Streaming answer");
    rerender(<>{renderTurn(settled, codeRunner)}</>);
    expect(screen.getByText("Streaming answer")).toBe(text);
  });

  it("shows a completed summary when a settled turn ends on a tool", () => {
    render(<>{renderBlocks([user("u1"), agent("a1", "I will inspect it."), tool("read", "read")], codeRunner)}</>);
    expect(screen.getByText(/Complete|Encountered a problem|Stopped|Working/)).toBeInTheDocument();
    expect(screen.queryByText("Complete", { ignore: ".sr-only" })).not.toBeInTheDocument();
    expect(screen.queryByText("I will inspect it.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Complete|Encountered a problem|Stopped/ }));
    expect(screen.getByText("I will inspect it.")).toBeInTheDocument();
  });

  it("keeps an explicit final visible when later read-only verification completes", () => {
    render(<>{renderBlocks([
      user("u1", "generate an artifact"),
      { ...agent("final", "Generated the artifact successfully."), presentationRole: "final" as const },
      tool("verify", "read", "done", { path: "work/result.svg" }),
      { ...agent("verification", "Verification confirmed the generated file."), presentationRole: "intermediate" as const },
    ], codeRunner)}</>);

    expect(screen.getByText("Generated the artifact successfully.")).toBeInTheDocument();
    expect(screen.queryByText("Verification confirmed the generated file.")).not.toBeInTheDocument();
    const summary = screen.getByText(/Complete|Encountered a problem|Stopped|Working/);
    fireEvent.click(summary);
    expect(screen.getByText("Verification confirmed the generated file.")).toBeInTheDocument();
  });

  it("copies only the final visible answer", () => {
    render(<>{renderBlocks([user("u1", "question"), agent("a1", "hidden narration"), tool("read", "read"), agent("a2", "visible answer")], codeRunner)}</>);
    const userMessage = document.getElementById("user-msg-u1")!;
    const agentCopy = screen.getAllByRole("button", { name: "Copy" }).find((button) => !userMessage.contains(button));
    fireEvent.click(agentCopy!);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("visible answer");
  });

  it("keeps user bubble geometry", () => {
    render(<>{renderBlocks([user("u1", "hello")], codeRunner)}</>);
    const bubble = document.getElementById("user-msg-u1")!;
    expect(bubble).toHaveClass("max-w-[min(var(--user-message-width),82%)]");
    expect(bubble.querySelector(".ui-user-message")).toHaveClass("rounded-bubble", "px-4", "py-2.5");
  });

  it("renders artifacts after the final answer", () => {
    render(<>{renderBlocks([user("u1"), agent("a1", "final answer"), { kind: "artifact-summary", id: "turn-artifacts-t1", turnId: "t1", assistantMessageId: "a1", artifacts: [{ path: "work/plot.png", kind: "image", mime: "image/png", size: 10 }] }], codeRunner)}</>);
    expect(screen.getByText("final answer")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /generated/i })).toBeInTheDocument();
  });
});

describe("message quoting", () => {
  it("quotes the selected fragment of one message and keeps it through the menu click", () => {
    render(<>{renderBlocks([user("u1", "question"), agent("a1", "Read the log twice")], codeRunner)}</>);
    const prose = screen.getByText("Read the log twice").firstChild!;
    selectRange(prose, 5, prose, 12);

    fireEvent.click(quoteMenu()!);

    expect(quoteMenu()).not.toBeInTheDocument();
    expect(Object.values(useMessageQuoteStore.getState().quotes)).toEqual([
      expect.objectContaining({ kind: "selection", text: "the log", messageText: "Read the log twice" }),
    ]);
  });

  it("offers no quote for a selection that spans two messages", () => {
    render(<>{renderBlocks([user("u1", "alpha first"), agent("a1", "beta second")], codeRunner)}</>);
    selectRange(screen.getByText("alpha first").firstChild!, 0, screen.getByText("beta second").firstChild!, 4);
    expect(quoteMenu()).not.toBeInTheDocument();
  });

  it("re-anchors the menu when the conversation scrolls under it", () => {
    let top = 100;
    Object.defineProperty(Range.prototype, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ top, left: 200, width: 10, height: 10, bottom: top + 10, right: 210, x: 200, y: top, toJSON: () => ({}) }),
    });
    try {
      render(<>{renderBlocks([user("u1", "question"), agent("a1", "Read the log twice")], codeRunner)}</>);
      const prose = screen.getByText("Read the log twice").firstChild!;
      selectRange(prose, 5, prose, 12);
      expect(quoteMenu()!.style.top).toBe("94px");

      top = 40;
      fireEvent.scroll(document);

      expect(quoteMenu()!.style.top).toBe("34px");
      expect(quoteMenu()!.style.left).toBe("205px");
    } finally {
      Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
    }
  });

  it("refuses code run output, which exists only in the runner panel", () => {
    const { container } = render(<RunnableCodeBlock code="print(42)" language="python" running={false} result={{ ok: true, stdout: "42", result: null, error: null }} onRun={() => {}} onCloseResult={() => {}}><code>print(42)</code></RunnableCodeBlock>);
    const frame = container.firstElementChild as HTMLElement;
    const output = container.querySelector("[data-quote-exclude] pre")!.firstChild!;
    selectRange(output, 0, output, 2);
    expect(selectedTextWithin(frame)).toBeNull();

    const code = container.querySelector("code")!;
    selectRange(code, 0, code, code.childNodes.length);
    expect(selectedTextWithin(frame)).toBe("print(42)");
  });
});

it("combines late artifact summaries only within their owning turn", () => {
  const summary = (turnId: string, start: number) => ({
    kind: "artifact-summary" as const, id: turnId + start, turnId, assistantMessageId: turnId,
    artifacts: Array.from({ length: 25 }, (_, i) => ({
      path: `result-${start + i}.pdf`, kind: "file", mime: "application/pdf", size: 1,
    })),
  });
  render(<>{renderBlocks([
    user("one"), { ...agent("first", "First"), turnId: "first" }, summary("first", 0),
    user("two"), { ...agent("second", "Second"), turnId: "second" }, summary("second", 0),
    summary("first", 25),
  ], codeRunner)}</>);
  const all = screen.getByRole("button", { name: "GENERATED · 50" });
  expect(screen.getByRole("button", { name: "GENERATED · 25" })).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByLabelText(/result-49/)).toBeNull();
  fireEvent.click(all);
  expect(screen.getByLabelText(/result-49/)).toBeVisible();
  fireEvent.click(all);
  expect(screen.queryByLabelText(/result-49/)).toBeNull();
});


describe("model-authored bibliographies", () => {
  function renderAnswer(answer: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}>{renderBlocks([agent("a1", answer)], codeRunner)}</QueryClientProvider>);
  }

  it.each(["## 参考文献", "## Bibliography"])("folds %s and keeps matching citations once", (heading) => {
    const answer = [
      "See 10.1000/alpha and 10.1000/beta.",
      "",
      heading,
      "1. A source with its original title. [DOI](https://doi.org/10.1000/alpha)",
      "2. A bibliography-only source. 10.1000/gamma",
      "",
      "## Limitations",
      "Small sample.",
    ].join("\n");
    renderAnswer(answer);
    const references = screen.getByRole("button", { name: "References" });
    expect(references).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Small sample.")).toBeVisible();
    expect(screen.queryByText(/original title|bibliography-only source/)).toBeNull();
    expect(screen.getByRole("link", { name: "References [1]" })).toBeVisible();
    expect(screen.getByRole("link", { name: "References [2]" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining(
      "[1] A source with its original title. [DOI](https://doi.org/10.1000/alpha)\n2. A bibliography-only source. 10.1000/gamma",
    ));
    fireEvent.click(references);
    const panel = within(document.getElementById(references.getAttribute("aria-controls")!)!);
    expect(panel.getByRole("link", { name: "DOI" })).toHaveAttribute("href", "https://doi.org/10.1000/alpha");
    expect(panel.queryByRole("link", { name: "10.1000/alpha" })).toBeNull();
    expect(panel.getByText("[1]")).toBeVisible();
    expect(panel.getByRole("button", { name: "Source details · 10.1000/alpha" })).toBeVisible();
    expect(panel.getByRole("link", { name: "10.1000/gamma" })).toBeVisible();
    expect(panel.getByRole("link", { name: "10.1000/beta" })).toBeVisible();
    expect(panel.queryByRole("button", { name: "References [3]" })).toBeNull();
  });

  it("uses body citation numbering as the primary number in the panel and copy", () => {
    const answer = [
      "See 10.1000/alpha, then 10.1000/beta.",
      "",
      "## References",
      "1. Beta (2021).",
      "   10.1000/beta",
      "2. Alpha (2020). 10.1000/alpha",
      "3. Original uncited entry. 10.1000/gamma",
    ].join("\n");
    renderAnswer(answer);
    expect(screen.getByRole("link", { name: "References [1]" })).toHaveAttribute("href", "https://doi.org/10.1000/alpha");
    expect(screen.getByRole("link", { name: "References [2]" })).toHaveAttribute("href", "https://doi.org/10.1000/beta");

    fireEvent.click(screen.getByRole("button", { name: "References" }));
    const beta = screen.getByText(/Beta \(2021\)/).closest("li")!;
    const alpha = screen.getByText(/Alpha \(2020\)/).closest("li")!;
    const uncited = screen.getByText(/Original uncited entry/).closest("li")!;
    expect(beta).toHaveClass("list-none");
    expect(alpha).toHaveClass("list-none");
    expect(uncited).not.toHaveClass("list-none");
    expect(beta).toHaveTextContent(/^\[2\]Beta/);
    expect(alpha).toHaveTextContent(/^\[1\]Alpha/);
    expect(uncited).not.toHaveTextContent(/\[3\]/);
    expect(within(beta).getByRole("link")).toHaveAttribute("href", "https://doi.org/10.1000/beta");
    expect(within(alpha).getByRole("link")).toHaveAttribute("href", "https://doi.org/10.1000/alpha");

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith([
      "See 10.1000/alpha[1], then 10.1000/beta[2].",
      "",
      "## References",
      "[2] Beta (2021).",
      "   10.1000/beta",
      "[1] Alpha (2020). 10.1000/alpha",
      "3. Original uncited entry. 10.1000/gamma",
    ].join("\n"));
  });

  it("supplies a numbered reference for an unnumbered bibliography paragraph", () => {
    const paragraph = "Smith (2020). Paper title. https://doi.org/10.1000/alpha";
    const answer = `See 10.1000/alpha.\n\n## References\n\n${paragraph}`;
    renderAnswer(answer);
    const href = "https://doi.org/10.1000/alpha";
    expect(screen.getByRole("link", { name: "References [1]" })).toHaveAttribute("href", href);

    const references = screen.getByRole("button", { name: "References" });
    fireEvent.click(references);
    const panel = within(document.getElementById(references.getAttribute("aria-controls")!)!);
    expect(panel.getByText("Smith (2020). Paper title.")).toBeVisible();
    const row = panel.getByRole("link", { name: "10.1000/alpha" });
    expect(row).toHaveAttribute("href", href);
    expect(row.closest("li")).toHaveTextContent(/^\[1\]/);
    expect(panel.getAllByText("[1]")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      `See 10.1000/alpha[1].\n\n## References\n\n${paragraph}\n[1] 10.1000/alpha — ${href}`,
    );
  });

  it("supplies the remaining body number when one entry cites two sources", () => {
    const entry = "Smith (2020). Paper title. 10.1000/alpha and arXiv:2401.12345v2";
    const answer = `See 10.1000/alpha and arXiv:2401.12345v2.\n\n## References\n1. ${entry}`;
    renderAnswer(answer);
    const doi = "https://doi.org/10.1000/alpha";
    const arxiv = "https://arxiv.org/abs/2401.12345v2";
    expect(screen.getByRole("link", { name: "References [1]" })).toHaveAttribute("href", doi);
    expect(screen.getByRole("link", { name: "References [2]" })).toHaveAttribute("href", arxiv);

    const references = screen.getByRole("button", { name: "References" });
    fireEvent.click(references);
    const panel = within(document.getElementById(references.getAttribute("aria-controls")!)!);
    const authored = panel.getByText(/Smith \(2020\)\. Paper title\./).closest("li")!;
    expect(authored).toHaveTextContent(/^\[1\]/);
    expect(within(authored).getByRole("link", { name: "10.1000/alpha" })).toHaveAttribute("href", doi);
    expect(within(authored).getByRole("link", { name: "arXiv:2401.12345v2" })).toHaveAttribute("href", arxiv);
    const row = panel.getByRole("link", { name: "2401.12345v2" });
    expect(row).toHaveAttribute("href", arxiv);
    expect(row.closest("li")).toHaveTextContent(/^\[2\]/);
    expect(panel.getAllByText("[1]")).toHaveLength(1);
    expect(panel.getAllByText("[2]")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      `See 10.1000/alpha[1] and arXiv:2401.12345v2[2].\n\n## References\n[1] ${entry}\n[2] 2401.12345v2 — ${arxiv}`,
    );
  });

  it("keeps a bibliography-only answer collapsed and copies it verbatim", () => {
    const answer = "## References\n1. An uncited work. 10.1000/gamma";
    renderAnswer(answer);
    expect(screen.queryByText(/An uncited work/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(answer);
    fireEvent.click(screen.getByRole("button", { name: "References" }));
    expect(screen.getByText(/An uncited work/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "References [1]" })).toBeNull();
  });
});
