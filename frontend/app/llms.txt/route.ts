import { llmsIndexDocument } from "@/lib/llms";
import { discoveryFailure, headers, readDiscovery } from "@/lib/discovery";

export async function GET() {
  const read = await readDiscovery();
  if (!read.ok) return discoveryFailure(read, "Discovery unavailable");
  return new Response(await llmsIndexDocument(read.data), {
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
}
