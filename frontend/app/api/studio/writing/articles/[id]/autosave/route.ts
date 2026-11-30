import { writingAction } from "@/lib/studio-writing-actions";

export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return writingAction(request, ctx.params, "autosave");
}
