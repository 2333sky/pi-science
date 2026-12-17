/** Build a composite cache key that uniquely identifies a session within
 *  a specific workspace. Session names, the message cache and the SSE resume
 *  cursors all key on (cwd, sessionId) because different workspaces can have
 *  sessions with the same ID. */
export function sessionKey(cwd: string, sessionId: string): string {
  return `${cwd}\0${sessionId}`;
}

/** Blank conversations are identified by their browser history entry. */
export function blankComposerDraftKey(cwd: string, locationKey: string): string {
  return sessionKey(cwd, `\0${locationKey}`);
}

/** A return link can reference the original blank draft from a new history entry. */
export function blankComposerKeyForLocation(cwd: string, location: { key: string; state?: unknown }): string {
  const restored = (location.state as { blankDraftKey?: unknown } | null)?.blankDraftKey;
  return typeof restored === "string" && restored.startsWith(blankComposerDraftKey(cwd, ""))
    ? restored
    : blankComposerDraftKey(cwd, location.key);
}
