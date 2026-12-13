// @vitest-environment jsdom
import { act, render, waitFor, cleanup, fireEvent } from "@testing-library/react";
import { afterEach, it, vi, expect } from "vitest";
import { inspectorTabId, useUiStore } from "@/lib/ui/store";
import ScientificWorkbench from "./Workbench";
import { ViewerHost } from "./ViewerHost";
import { apiRequest } from "@/lib/client/api";
import { request } from "@/lib/client/http";
vi.mock("@/lib/client/http", () => ({ request: vi.fn() }));
vi.mock("@/lib/client/api", () => ({ apiRequest: vi.fn(async () => []), ApiError: Error }));
vi.mock("../TableView", () => ({ TableView: () => null }));
afterEach(cleanup);
it("registers unsaved workbench edits for tab close and close all", async () => {
  const data = {
    variant: "workbench" as const,
    title: "test",
    token: "one",
    cwd: "project",
    path: "demo.csv",
    sha256: "a".repeat(64),
  };
  const id = inspectorTabId(data),
    state = useUiStore.getState;
  state().openInspector(data);
  render(<ScientificWorkbench data={data} tabId={id} />);
  await waitFor(() => expect(state().inspectorEdits[id]?.dirty).toBe(true));
  act(() => state().closeInspectorTab(id));
  expect(state().inspectorCloseRequest?.ids).toContain(id);
  await act(() => state().resolveInspectorClose("cancel"));
  act(() => state().closeAllInspectorTabs());
  expect(state().inspectorCloseRequest?.ids).toContain(id);
  await act(() => state().resolveInspectorClose("discard"));
  expect(state().inspectorTabs).toHaveLength(0);
});
it("does not fetch over supplied preview text", () => {
  vi.mocked(request).mockClear();
  render(<ViewerHost kind="table" filename="demo.csv" url="/unavailable" text="a,b" />);
  expect(request).not.toHaveBeenCalled();
});

it("refreshes clean boards on focus and protects drafts from remote revisions", async () => {
  const id = crypto.randomUUID(),
    panelId = crypto.randomUUID();
  let revision = 1;
  const api = vi.mocked(apiRequest);
  api.mockImplementation(async (url) => {
    const title = "revision " + revision;
    if (url.includes(id))
      return {
        id,
        revision,
        spec: {
          title,
          template: "auto",
          panels: [
            {
              id: panelId,
              source: { path: "demo.csv", sha256: "a".repeat(64), binding: "artifact" },
              viewerId: "science.table",
              settingsVersion: 1,
            },
          ],
        },
      };
    return [{ id, title, revision }];
  });
  const view = render(
    <ScientificWorkbench
      data={{ variant: "workbench", title: "test", token: "open", cwd: "project", boardId: id }}
    />,
  );
  await view.findByDisplayValue("revision 1");
  revision++;
  fireEvent.focus(window);
  const input = await view.findByDisplayValue("revision 2");
  fireEvent.change(input, { target: { value: "draft" } });
  revision++;
  fireEvent.focus(window);
  await view.findByRole("alert");
  expect(view.getByDisplayValue("draft")).toBeTruthy();
  api.mockReset();
});
