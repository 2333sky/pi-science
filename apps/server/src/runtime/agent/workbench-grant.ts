import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const grantSchema = z.strictObject({
  cwd: z.string(),
  sessionId: z.string().min(1),
  scope: z.literal("workspace"),
  delegated: z.literal(false),
  expires: z.int(),
});
type Grant = z.infer<typeof grantSchema>;
function sign(secret: string, payload: string, body: unknown) {
  return createHmac("sha256", secret)
    .update("workbench:v1:" + payload + ":" + JSON.stringify(body))
    .digest();
}
export function signWorkbench(secret: string, grant: Grant, body: unknown) {
  const payload = Buffer.from(JSON.stringify(grant)).toString("base64url");
  return payload + "." + sign(secret, payload, body).toString("base64url");
}
export function verifyWorkbench(secret: string, token: unknown, body: unknown) {
  if (!secret || typeof token !== "string" || token.length > 4096) return;
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length) return;
  const bytes = Buffer.from(signature, "base64url");
  if (bytes.length !== 32 || !timingSafeEqual(bytes, sign(secret, payload, body))) return;
  const result = grantSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString()));
  if (result.success && result.data.expires > Date.now()) return result.data;
}
