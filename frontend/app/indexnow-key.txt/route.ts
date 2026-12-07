import { indexNowKey } from "@/lib/indexnow";

/** The IndexNow key as plain text (the engines fetch it to check a submission). 404 when no key is configured. */
export function GET() {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}
