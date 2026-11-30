import { writingAction } from "@/lib/studio-writing-actions";

export function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return writingAction(request, ctx.params, "revisions", "GET");
}
