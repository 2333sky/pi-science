import type { FileHandle } from "node:fs/promises";
import type { FastifyReply } from "fastify";

export async function serveBytes(
  handle: FileHandle,
  reply: FastifyReply,
  type: string,
  hash?: string,
) {
  try {
    const { size, mtimeMs, ino, ctimeMs } = await handle.stat();
    const tag = hash ? '"' + hash + '"' : 'W/"' + [ino, size, mtimeMs, ctimeMs].join("-") + '"';
    const headers = reply.request.headers;
    reply
      .header("Accept-Ranges", "bytes")
      .header("ETag", tag)
      .header("Cache-Control", "private, no-cache");
    if (headers["if-none-match"] === tag) {
      await handle.close();
      return reply.code(304).send();
    }
    const range = headers.range;
    if (range && (!headers["if-range"] || (hash && headers["if-range"] === tag))) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      const start = match?.[1] ? Number(match[1]) : Math.max(0, size - Number(match?.[2]));
      const end = match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
      if (!match || start > end || start >= size) {
        await handle.close();
        return reply
          .code(416)
          .header("Content-Range", "bytes */" + size)
          .send();
      }
      return reply
        .code(206)
        .header("Content-Range", "bytes " + start + "-" + end + "/" + size)
        .header("Content-Length", end - start + 1)
        .type(type)
        .send(handle.createReadStream({ start, end }));
    }
    return reply.header("Content-Length", size).type(type).send(handle.createReadStream());
  } catch (error) {
    await handle.close();
    throw error;
  }
}
