import { it, expect, vi } from "vitest";
import { request } from "@/lib/client/http";
import { sourceUrl, readBytes, SizeLimit, checkDensity } from "./data";
vi.mock("@/lib/client/http", () => ({ request: vi.fn() }));
it("rejects oversized declarations, streams and decoded grids", async () => {
  const fetch = vi.mocked(request);
  const signal = new AbortController().signal;
  fetch.mockResolvedValueOnce(
    new Response("x", { headers: { "Content-Length": String(201 * 1024 * 1024) } }),
  );
  await expect(readBytes("a", signal, "msa")).rejects.toThrow(SizeLimit);
  const chunk = new Uint8Array(1024 * 1024);
  fetch.mockResolvedValueOnce(
    new Response(
      new ReadableStream({
        pull(c) {
          c.enqueue(chunk);
        },
      }),
    ),
  );
  await expect(readBytes("map", signal, "mapping")).rejects.toThrow(SizeLimit);
  const grid = new ArrayBuffer(1024);
  new Int32Array(grid).set([512, 512, 512, 2]);
  expect(() => checkDensity(grid)).toThrow(SizeLimit);
});
it("limits concurrent reads and cancels queued work", async () => {
  const fetch = vi.mocked(request);
  fetch.mockClear();
  const controller = new AbortController();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  fetch.mockImplementation(async () => {
    await gate;
    return new Response("data");
  });
  const pair = ["a", "b"].map((url) => readBytes(url, new AbortController().signal));
  const queued = readBytes("c", controller.signal);
  controller.abort();
  await expect(queued).rejects.toMatchObject({ name: "AbortError" });
  release();
  await Promise.all(pair);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("scopes private content to the draft revision, including encoded paths", () => {
  const url = new URL(
    sourceUrl(
      "/project",
      "board",
      { binding: "snapshot", path: "data/a & b.csv", sha256: "a".repeat(64) },
      3,
    ),
    "https://localhost",
  );
  expect(url.searchParams.get("revision")).toBe("3");
  expect(url.searchParams.get("path")).toBe("data/a & b.csv");
});
