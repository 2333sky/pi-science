import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  copyFile,
  link,
  lstat,
  mkdir,
  open,
  rm,
  writeFile,
  type FileHandle,
} from "node:fs/promises";
import { join } from "node:path";
import { isArtifactSurfaceablePath } from "./artifact-surface-policy.js";
import { metadataRoot, readJsonLines, workspaceFile } from "../../storage/persistence.js";
import { resolveWorkspaceFile, validateWorkspaceCwd } from "../../security/workspace-security.js";

interface ArtifactContentManifest {
  path?: string;
  sha256?: string;
}

export interface ResolvedArtifactContent {
  handle: FileHandle;
  path: string;
  size: number;
}

const SHA256_RE = /^[0-9a-f]{64}$/;

function normalizeArtifactPath(path: string): string {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\/+/, "");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized.split("/").some((part) => part === "..") ||
    !isArtifactSurfaceablePath(normalized)
  ) {
    throw new Error("Artifact path is not available for automatic preview");
  }
  return normalized;
}

export async function sha256File(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function artifactContentDirectory(cwd: string): Promise<string> {
  const root = metadataRoot(cwd);
  await mkdir(root, { recursive: true });
  const rootInfo = await lstat(root);
  if (rootInfo.isSymbolicLink())
    throw new Error("Workspace .pi-science directory must not be a symbolic link");
  const directory = join(root, "artifact-content");
  await mkdir(directory, { recursive: true });
  const directoryInfo = await lstat(directory);
  if (directoryInfo.isSymbolicLink())
    throw new Error("Artifact content directory must not be a symbolic link");
  return directory;
}

async function existingSnapshotValid(path: string, expectedSha256: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error("Artifact content snapshot must be a regular file");
    if ((await sha256File(path)) !== expectedSha256)
      throw new Error("Artifact content snapshot hash mismatch");
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

// Cache only immutable snapshots. Verify and serve through the same descriptor.
// Positional reads leave its cursor at zero for readFile and range consumers.
const verified = new Map<string, string>();
async function verifiedFile(
  file: string,
  path: string,
  sha256: string,
  cache: boolean,
): Promise<ResolvedArtifactContent> {
  const lexical = await lstat(file, { bigint: true });
  if (!lexical.isFile()) throw new Error("Expected a regular file");
  const handle = await open(file, "r");
  try {
    const info = await handle.stat({ bigint: true });
    if (!info.isFile() || lexical.ino !== info.ino || lexical.dev !== info.dev)
      throw new Error("File replaced");
    const identity = (s: typeof info) =>
      [s.dev, s.ino, s.size, s.mtimeNs, s.ctimeNs, sha256].join(":");
    const key = identity(info);
    const reusable = cache && info.ino !== 0n && info.ctimeNs % 1000000n !== 0n;
    if (!reusable || verified.get(file) !== key) {
      const hash = createHash("sha256");
      const chunk = Buffer.allocUnsafe(256 * 1024);
      let offset = 0;
      while (offset < Number(info.size)) {
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, offset);
        if (!bytesRead) break;
        hash.update(chunk.subarray(0, bytesRead));
        offset += bytesRead;
      }
      if (hash.digest("hex") !== sha256 || identity(await handle.stat({ bigint: true })) !== key)
        throw new Error("Artifact content snapshot hash mismatch");
    }
    if (reusable) {
      verified.delete(file);
      verified.set(file, key);
      if (verified.size > 256) verified.delete(verified.keys().next().value!);
    }
    return { handle, path, size: Number(info.size) };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

async function installSnapshot(
  directory: string,
  temporary: string,
  sha256: string,
): Promise<void> {
  const destination = join(directory, sha256);
  if (await existingSnapshotValid(destination, sha256)) return;
  try {
    await link(temporary, destination);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    await existingSnapshotValid(destination, sha256);
  }
}

export async function persistArtifactFile(
  cwd: string,
  sourcePath: string,
  expectedSha256: string,
): Promise<void> {
  const sha256 = expectedSha256.toLowerCase();
  if (!SHA256_RE.test(sha256)) throw new Error("Invalid artifact SHA-256");
  const directory = await artifactContentDirectory(cwd);
  const destination = join(directory, sha256);
  if (await existingSnapshotValid(destination, sha256)) return;
  const temporary = join(directory, `.${sha256}.${process.pid}.${randomUUID()}.tmp`);
  try {
    await copyFile(sourcePath, temporary);
    if ((await sha256File(temporary)) !== sha256)
      throw new Error("Artifact changed while its immutable content was being captured");
    await installSnapshot(directory, temporary, sha256);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}

export async function persistArtifactBytes(
  cwd: string,
  expectedSha256: string,
  bytes: Buffer,
): Promise<void> {
  const sha256 = expectedSha256.toLowerCase();
  if (!SHA256_RE.test(sha256)) throw new Error("Invalid artifact SHA-256");
  if (createHash("sha256").update(bytes).digest("hex") !== sha256)
    throw new Error("Artifact bytes do not match their SHA-256");
  const directory = await artifactContentDirectory(cwd);
  const destination = join(directory, sha256);
  if (await existingSnapshotValid(destination, sha256)) return;
  const temporary = join(directory, `.${sha256}.${process.pid}.${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, bytes, { flag: "wx" });
    await installSnapshot(directory, temporary, sha256);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}

/** Resolve an immutable published artifact body. For manifests created before
 * snapshot storage existed, the current workspace file is used only when its
 * bytes still match the requested hash; stale content is never substituted. */
export async function resolveArtifactContent(
  cwd: string,
  requestedPath: string,
  expectedSha256: string,
): Promise<ResolvedArtifactContent> {
  const sha256 = expectedSha256.toLowerCase();
  if (!SHA256_RE.test(sha256)) throw new Error("Invalid artifact SHA-256");
  const workspace = await validateWorkspaceCwd(cwd);
  const requested = normalizeArtifactPath(requestedPath);
  const manifests = await readJsonLines<ArtifactContentManifest>(
    workspaceFile(workspace, "artifacts.jsonl"),
  );
  const manifest = manifests.find(
    (item) => item.path === requested && item.sha256?.toLowerCase() === sha256,
  );
  if (!manifest) {
    throw new Error("Artifact content hash is not published for this path");
  }
  // Use the matched manifest values below, rather than request values. Apart
  // from making the trust boundary explicit, this prevents a request path or
  // hash from becoming a filesystem path even after validation.
  const path = normalizeArtifactPath(manifest.path ?? "");

  try {
    return await resolveSnapshot(workspace, path, manifest.sha256!.toLowerCase());
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  // Legacy fallback: preserve correctness rather than returning whatever now
  // happens to occupy the path. Reject lexical symlinks and verify the bytes.
  let lexical = workspace;
  for (const part of path.split("/")) {
    lexical = join(lexical, part);
    const info = await lstat(lexical);
    if (info.isSymbolicLink())
      throw new Error("Symlinks are not available for automatic artifact preview");
  }
  const current = await resolveWorkspaceFile(workspace, path);
  return verifiedFile(current, path, sha256, false);
}

/** Private snapshots have no mutable workspace fallback. Only use authorized records. */
export async function resolveSnapshot(workspace: string, path: string, sha256: string) {
  if (!SHA256_RE.test(sha256)) throw new Error("Invalid hash");
  const root = metadataRoot(workspace);
  const directory = join(root, "artifact-content");
  for (const dir of [root, directory]) {
    if (!(await lstat(dir)).isDirectory()) throw new Error("Invalid snapshot directory");
  }
  const filename = Buffer.from(sha256, "hex").toString("hex");
  return verifiedFile(join(directory, filename), normalizeArtifactPath(path), sha256, true);
}
