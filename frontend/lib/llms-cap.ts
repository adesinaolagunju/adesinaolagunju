/** The full llms file is capped at 1.5 MB (UTF-8 bytes). Pure, so it is unit tested. */
export const LLMS_FULL_CAP_BYTES = 1_500_000;

/**
 * Joins the header and the blocks in order. The first block that would pass the cap stops the list, and the file
 * ends with "(truncated)". The newest blocks come first, so the cap drops the oldest content.
 */
export function capBlocks(header: string, blocks: string[], cap: number = LLMS_FULL_CAP_BYTES): { text: string; truncated: boolean } {
  const kept = [header];
  let size = Buffer.byteLength(header);
  let truncated = false;
  for (const block of blocks) {
    const bytes = Buffer.byteLength(block);
    if (size + bytes > cap) { truncated = true; break; }
    kept.push(block);
    size += bytes;
  }
  if (truncated) kept.push("(truncated)\n");
  return { text: kept.join("\n").replace(/\n{3,}/g, "\n\n") + "\n", truncated };
}
