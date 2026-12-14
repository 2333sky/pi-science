import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { FeedbackProvider } from "../../components/feedback/FeedbackProvider";
import { WorkspaceProvider } from "../../lib/workspace";
import { useRuntimeStore } from "../../lib/agent-runtime";
import { useUiStore } from "../../lib/ui";
import { apiRequest } from "../../lib/client/api";
import { skillsMutations } from "../../lib/skills/skills-mutations";
import i18n from "../../i18n";
import { ProjectsLayout } from "../layout/ProjectsLayout";
import { ToolsPage } from "./ToolsPage";

vi.mock("../../lib/client/api", () => ({ apiRequest: vi.fn() }));

beforeAll(async () => {
  await i18n.changeLanguage("en");
  await import("../../components/settings/SkillsTab");
}, 15_000);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("protects a real Skills draft during history navigation and while saving", async () => {
  localStorage.clear();
  vi.mocked(apiRequest).mockImplementation(async (url) => {
    if (url === "/api/workspaces") return [];
    if (url.startsWith("/api/settings/skills")) return { configured: true, skills: [], workspaces: ["proj"] };
    if (url.startsWith("/api/settings/subagents")) return { agents: [] };
    if (url.startsWith("/api/mcp/connectors")) return { connectors: [] };
    if (url.startsWith("/api/environments/workspace")) return { ready: false };
    if (url.startsWith("/api/environments")) return { environments: [] };
    return {};
  });
  let completeSave!: (result: { ok: boolean }) => void;
  const save = vi.spyOn(skillsMutations, "create").mockImplementation(() => new Promise((resolve) => {
    completeSave = resolve;
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const global = "/tools?section=overview";
  const workspace = "/workspace/proj/tools?section=skills";
  const router = createMemoryRouter([{
    element: <WorkspaceProvider><ProjectsLayout /></WorkspaceProvider>,
    children: [
      { path: "/tools", element: <ToolsPage /> },
      { path: "/workspace/:cwd/tools", element: <ToolsPage /> },
    ],
  }], { initialEntries: [global, workspace] });
  useRuntimeStore.setState({ cwd: "proj", sessions: [], sessionsLoaded: true });
  useUiStore.setState({ inspectorOpen: false, inspectorTabs: [], settingsOpen: false });
  render(<QueryClientProvider client={client}><FeedbackProvider><RouterProvider router={router} /></FeedbackProvider></QueryClientProvider>);

  const openEditor = async () => {
    fireEvent.click(await within(screen.getByRole("main")).findByText("Add skill", { exact: true }));
    fireEvent.click(await screen.findByText("Write from scratch", { exact: true }));
    const editor = within(await screen.findByRole("dialog", { name: "Create skill" }));
    fireEvent.change(editor.getByRole("textbox", { name: "Name" }), { target: { value: "review-notes" } });
    fireEvent.change(editor.getByRole("textbox", { name: "Description" }), { target: { value: "Review project notes" } });
    fireEvent.change(editor.getByRole("textbox", { name: "Markdown body" }), { target: { value: "Summarize the notes." } });
    return editor;
  };
  const editor = await openEditor();
  const beforeUnload = new Event("beforeunload", { cancelable: true });
  expect(window.dispatchEvent(beforeUnload)).toBe(false);

  await act(async () => { await router.navigate(-1); });
  const confirmation = await screen.findByRole("alertdialog");
  fireEvent.click(within(confirmation).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(router.state.blockers.values().next().value?.state).toBe("unblocked"));
  expect(router.state.location.pathname + router.state.location.search).toBe(workspace);
  expect(editor.getByRole("textbox", { name: "Markdown body" })).toHaveValue("Summarize the notes.");

  fireEvent.click(editor.getByRole("button", { name: "Save" }));
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => { await router.navigate(-1); });
  expect(router.state.location.pathname + router.state.location.search).toBe(workspace);
  expect(editor.getByRole("textbox", { name: "Markdown body" })).toBeDisabled();
  expect(screen.queryByRole("alertdialog")).toBeNull();

  await act(async () => { completeSave({ ok: true }); });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Create skill" })).toBeNull());
  expect(window.dispatchEvent(new Event("beforeunload", { cancelable: true }))).toBe(true);
  await act(async () => { await router.navigate(-1); });
  await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe(global));
  expect(screen.queryByRole("alertdialog")).toBeNull();

  await act(async () => { await router.navigate(1); });
  await openEditor();
  await act(async () => { await router.navigate("/tools?section=mcp"); });
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard changes" }));
  await waitFor(() => expect(router.state.location.search).toBe("?section=mcp"));
  expect(router.state.location.pathname).toBe("/tools");
  client.clear();
});
