import "server-only";
import { canonical, structuredOrigin, getStructuredIdentity } from "./seo";
import { text, type Discovery, type RecordItem } from "./discovery";
import { getPublicIdentity, type IdentitySection } from "./public-identity";
import { getServices } from "./public-editorial";
import { getPublicProject } from "./public-portfolio";
import { getReadingArticle } from "./public-articles";
import { getPublicCareer } from "./public-career";
import { optionalPublic, readPublicOrUnavailable } from "./public-fetch";
import { clipText } from "./structured-data";
import { capBlocks } from "./llms-cap";

/** Markdown link text: no brackets, parentheses or line breaks. */
function label(value: string): string { return text(value).replace(/[[\]()\\]/g, "").trim(); }

function slugOf(url: string): string {
  try { return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? ""); } catch { return ""; }
}

/** The header both files share: the owner's name, a one-line summary (headline and a short bio), and a paragraph. */
function header(data: Discovery): string[] {
  const name = label(data.profile.name);
  const bio = clipText(data.profile.bio || "", 240);
  const summary = [data.profile.headline, bio].map((part) => part.trim()).filter(Boolean).join(". ");
  const lines = [`# ${name}`, ""];
  if (summary) lines.push(`> ${summary.replace(/\.\.$/, ".")}`, "");
  lines.push(`This site publishes the public work of ${name}: case studies, articles, services, photographs and initiatives. ` +
    "Drafts, private items and confidential material are never included.", "");
  return lines;
}

function publishedRecords(data: Discovery, kind: RecordItem["kind"]): RecordItem[] {
  return data.records.filter((item) => item.kind === kind)
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
}

/** /llms.txt: the index of the site, in the llmstxt.org format (H2 sections of markdown links). */
export async function llmsIndexDocument(data: Discovery): Promise<string> {
  const origin = structuredOrigin();
  const lines = header(data);
  const career = await readPublicOrUnavailable(getPublicCareer());
  const resume = career.ok && career.data.navigation.includes("resume");
  lines.push("## About", "", `- [About](${canonical("/about")})`, `- [Experience](${canonical("/experience")})`);
  if (resume) lines.push(`- [Résumé (PDF)](${canonical("/resume.pdf")})`);
  const projects = publishedRecords(data, "project");
  lines.push("", "## Work", "");
  for (const item of projects) lines.push(`- [${label(item.title)}](${item.url})${item.summary ? `: ${clipText(label(item.summary), 200)}` : ""}`);
  const services = optionalPublic(await readPublicOrUnavailable(getServices())) ?? [];
  lines.push("", "## Services", "");
  for (const service of services) {
    const url = origin ? `${origin}/services#${service.slug}` : canonical("/services");
    lines.push(`- [${label(service.name)}](${url})${service.summary ? `: ${clipText(label(service.summary), 200)}` : ""}`);
  }
  lines.push("", "## Insights", "");
  for (const topic of publishedRecords(data, "topic")) {
    lines.push(`- [${label(topic.title)}](${topic.url})${topic.summary ? `: ${clipText(label(topic.summary), 200)}` : ""}`);
  }
  for (const article of publishedRecords(data, "article").slice(0, 20)) {
    lines.push(`- [${label(article.title)}](${article.url})${article.summary ? `: ${clipText(label(article.summary), 200)}` : ""}`);
  }
  lines.push("", "## Optional", "", `- [Gallery](${canonical("/gallery")})`, `- [Initiatives](${canonical("/initiatives")})`,
    `- [Contact](${canonical("/contact")})`, `- [RSS feed](${canonical("/feed.xml")})`);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n") + "\n";
}

/** /llms-full.txt: the content itself. Every item has a `## <title>` heading and a `URL:` line. Capped at 1.5 MB. */
export async function llmsFullDocument(data: Discovery): Promise<string> {
  const blocks: string[] = [];
  const add = (block: string) => { blocks.push(block); };

  // About: the biography, the chapters, the philosophy and the pillars (the published identity sections).
  const identity = optionalPublic(await readPublicOrUnavailable(getPublicIdentity()));
  const sections: IdentitySection[] = identity?.sections ?? [];
  const aboutParts = [identity?.bio ?? "", ...sections.map((section) => `### ${label(section.title)}\n\n${text(section.body)}`)]
    .map((part) => part.trim()).filter(Boolean);
  add(`## About\n\nURL: ${canonical("/about")}\n\n${aboutParts.join("\n\n")}\n`);

  // Experience: the roles that are not confidential, the education and the verified credentials (structured identity).
  const structured = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  if (structured) {
    const roles = structured.experience.map((item) => `- ${label(item.role)}${item.organization ? `, ${label(item.organization)}` : ""}${item.current ? " (current)" : ""}`);
    const education = structured.education.map((item) => `- ${label(item.name)}`);
    const credentials = structured.credentials.map((item) => `- ${label(item.name)}${item.issuer ? `, ${label(item.issuer)}` : ""}${item.url ? ` (verification: ${item.url})` : ""}`);
    add(`## Experience\n\nURL: ${canonical("/experience")}\n\n${[
      roles.length ? `Roles:\n${roles.join("\n")}` : "", education.length ? `Education:\n${education.join("\n")}` : "",
      credentials.length ? `Verified credentials:\n${credentials.join("\n")}` : "",
    ].filter(Boolean).join("\n\n")}\n`);
  }

  // Case studies: summary, problem, solution, architecture, outcomes and the sections, from each published case study.
  for (const item of publishedRecords(data, "project")) {
    const project = optionalPublic(await readPublicOrUnavailable(getPublicProject(slugOf(item.url))));
    if (!project) continue;
    const body = [project.summary, project.problem && `Problem: ${text(project.problem)}`, project.solution && `Solution: ${text(project.solution)}`,
      project.architecture && `Architecture: ${text(project.architecture)}`, project.outcomes && `Outcomes: ${text(project.outcomes)}`,
      ...project.sections.map((section) => `### ${label(section.title)}\n\n${text(section.body)}`)].filter(Boolean);
    add(`## ${label(project.title)}\n\nURL: ${item.url}\n\n${body.join("\n\n")}\n`);
  }

  // Services: each published service with its summary and deliverables.
  for (const service of optionalPublic(await readPublicOrUnavailable(getServices())) ?? []) {
    const url = structuredOrigin() ? `${structuredOrigin()}/services#${service.slug}` : canonical("/services");
    add(`## Service: ${label(service.name)}\n\nURL: ${url}\n\n${[service.summary, service.deliverables.length ? `Deliverables: ${service.deliverables.join("; ")}` : ""]
      .filter(Boolean).join("\n\n")}\n`);
  }

  // Articles: the full text, newest first. An article that cannot be read is skipped, never shown half-written.
  for (const item of publishedRecords(data, "article")) {
    const article = optionalPublic(await readPublicOrUnavailable(getReadingArticle(slugOf(item.url))));
    if (!article) continue;
    add(`## ${label(article.title)}\n\nURL: ${item.url}\nPublished: ${article.published_at}\n\n${text(article.plain_text)}\n`);
  }
  return capBlocks(header(data).join("\n"), blocks).text;
}
