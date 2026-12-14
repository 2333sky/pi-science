import { blankComposerKeyForLocation } from "../client/session-key";
import { conversationSessionId } from "./session-route";

/** Per-workspace source research route for auxiliary pages (memory, runs,
 *  files, future research tools).
 *
 *  The source is captured only while the user is on a research route, so
 *  switching between auxiliary pages never replaces it with another auxiliary
 *  route. Session storage keeps it for the current tab and survives reloads;
 *  the last-conversation registry is the fallback when no source was captured.
 */
export interface ResearchRoute {
  cwd: string;
  path: string;
  sessionId?: string;
  blankKey?: string;
}

const cache = new Map<string, ResearchRoute>();
const storageKey = (cwd: string) => `pi-science.research-return.${encodeURIComponent(cwd)}`;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberResearchRoute(cwd: string, route: ResearchRoute): void {
  if (route.cwd !== cwd) return;
  cache.set(cwd, route);
  try {
    storage()?.setItem(storageKey(cwd), JSON.stringify(route));
  } catch {
    // Session storage can be unavailable in an embedded browser.
  }
}

export function readResearchRoute(cwd: string): ResearchRoute | null {
  const parsed = (() => {
    try {
      const raw = storage()?.getItem(storageKey(cwd));
      if (!raw) return null;
      return JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  })();
  const route = parsed ?? cache.get(cwd) ?? null;
  if (!isResearchRoute(cwd, route)) {
    cache.delete(cwd);
    try { storage()?.removeItem(storageKey(cwd)); } catch { /* ignore */ }
    return null;
  }
  return route;
}

export function forgetResearchRoute(cwd: string, sessionId?: string): void {
  const current = readResearchRoute(cwd);
  if (sessionId && current?.sessionId !== sessionId) return;
  cache.delete(cwd);
  try { storage()?.removeItem(storageKey(cwd)); } catch { /* ignore */ }
}

function isResearchRoute(cwd: string, value: unknown): value is ResearchRoute {
  if (!value || typeof value !== "object") return false;
  const route = value as Partial<ResearchRoute>;
  if (route.cwd !== cwd || typeof route.path !== "string") return false;
  if (route.sessionId !== undefined && typeof route.sessionId !== "string") return false;
  if (route.blankKey !== undefined && typeof route.blankKey !== "string") return false;
  const root = `/workspace/${encodeURIComponent(cwd)}`;
  const pathname = route.path.split("?", 1)[0];
  return pathname === root || pathname.startsWith(`${root}/`);
}

/** Capture a research route as this workspace's source. Auxiliary pages never
 *  replace the source, so switching between them keeps the original research. */
export function rememberLocationAsResearch(cwd: string, location: { pathname: string; search: string; key: string; state?: unknown }) {
  const root = `/workspace/${encodeURIComponent(cwd)}`;
  const sessionId = conversationSessionId(location.pathname);
  if (sessionId) {
    // A session-scoped runs view is still navigation chrome around the
    // research; keep the source clean so a later return lands on the research.
    rememberResearchRoute(cwd, { cwd, path: sessionResearchPath(cwd, sessionId, location.search), sessionId });
    return;
  }
  if (location.pathname === root || location.pathname === `${root}/new`) {
    const search = stripRunsSearchParams(location.search);
    rememberResearchRoute(cwd, {
      cwd,
      path: location.pathname + (search ? `?${search}` : ""),
      blankKey: blankComposerKeyForLocation(cwd, location),
    });
    return;
  }
}

/** Remove runs-only query parameters while preserving the source session and
 *  unrelated parameters. */
export function stripRunsSearchParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of ["view", "execution", "session_id"]) params.delete(key);
  return params.toString();
}

export function sessionResearchPath(cwd: string, sessionId: string, search = ""): string {
  const root = `/workspace/${encodeURIComponent(cwd)}`;
  const cleaned = stripRunsSearchParams(search);
  return `${root}/session/${encodeURIComponent(sessionId)}${cleaned ? `?${cleaned}` : ""}`;
}
