import "server-only";
import { canonical } from "./seo";
import { text, type Discovery } from "./discovery";

function label(value: string): string { return text(value).replace(/[[\]()\\]/g, ""); }

export function llmsDocument(data: Discovery, full: boolean): string {
  const lines = [`# ${label(data.profile.name)}`, "", `> ${label(data.profile.headline || data.profile.name)}`, "",
    "## Public pages", "", `- [About](${canonical("/about")})`, `- [Experience](${canonical("/experience")})`,
    `- [Initiatives](${canonical("/initiatives")})`, `- [Services](${canonical("/services")})`,
    `- [Insights](${canonical("/insights")})`, `- [Work](${canonical("/work")})`,
    `- [Gallery](${canonical("/gallery")})`, `- [Résumé (PDF)](${canonical("/resume.pdf")})`];
  if (full) {
    if (data.profile.bio) lines.push("", "## Biography", "", text(data.profile.bio));
    for (const kind of ["article", "project", "gallery"] as const) {
      const items = data.records.filter((item) => item.kind === kind).slice(0, 100);
      if (!items.length) continue;
      lines.push("", `## ${kind === "article" ? "Articles" : kind === "project" ? "Projects" : "Gallery"}`, "");
      for (const item of items) lines.push(`- [${label(item.title)}](${item.url}): ${text(item.summary).slice(0, 500)}`);
    }
  }
  return lines.join("\n") + "\n";
}
