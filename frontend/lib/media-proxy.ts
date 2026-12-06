import "server-only";
import { cookies } from "next/headers";
import { revalidatePublicAfterWrite } from "@/lib/public-revalidation";

export async function mediaProxy(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: Uint8Array, contentType?: string) {
  const access = (await cookies()).get("admin_access")?.value;
  const secret = process.env.INTERNAL_AUTH_SECRET;
  if (!access || !secret) return null;
  try {
    // Admin traffic: the private origin only, exactly as studioProxy. The internal secret never goes to the public origin.
    const response = await fetch(new URL(path, process.env.BACKEND_URL ?? "http://localhost:8001"), {
      method,
      headers: {
        "X-Internal-Auth": secret,
        Authorization: `Bearer ${access}`,
        ...(contentType ? { "Content-Type": contentType } : {}),
      },
      ...(body ? { body: new Blob([new Uint8Array(body)]) } : {}),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    // Media changes (uploads, metadata, visibility, deletes) alter what public pages show.
    if (method !== "GET" && response.ok) revalidatePublicAfterWrite(path);
    return response;
  } catch {
    return null;
  }
}

export async function boundedBody(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 9 * 1024 * 1024) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return new Uint8Array(Buffer.concat(chunks));
  } catch {
    return null;
  }
}
