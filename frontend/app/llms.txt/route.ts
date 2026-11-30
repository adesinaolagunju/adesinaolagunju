import { llms } from "@/lib/llms";
import { headers } from "@/lib/discovery";

export async function GET() {
  const body = await llms(false);
  return new Response(body ?? "Discovery unavailable", { status: body ? 200 : 503,
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
}
