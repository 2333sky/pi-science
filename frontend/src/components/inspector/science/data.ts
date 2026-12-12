import { request } from "@/lib/client/http";
import { previewUrl } from "@/lib/files";
import type { Panel } from "@pi-science/contracts/workbench";

export function sourceUrl(cwd: string, id: string, source: Panel["source"]) {
  if (source.binding === "snapshot")
    return (
      "/api/workbenches/" +
      id +
      "/content/" +
      source.sha256 +
      "?" +
      new URLSearchParams({ cwd, path: source.path })
    );
  return previewUrl(source.path, "workspace", cwd, source.sha256);
}
export async function readBytes(url: string, signal: AbortSignal) {
  const response = await request(url, { signal, timeoutMs: null, cache: "no-cache" });
  if (response.status !== 200) throw new Error(response.statusText);
  return response.arrayBuffer();
}
export async function probe(url: string, signal: AbortSignal) {
  const response = await request(url, {
    headers: { Range: "bytes=0-0" },
    signal,
    cache: "no-store",
  });
  await response.body?.cancel();
  if (![200, 206, 416].includes(response.status)) throw new Error(response.statusText);
  return response.headers.get("etag");
}
