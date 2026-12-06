import Link from "next/link";
import { discovery } from "@/lib/discovery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Knowledge", "/knowledge"); }

export default async function KnowledgePage() {
  const result = await readPublicOrUnavailable(discovery());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const data = result.data;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16">
    <h1 className="text-4xl font-semibold">Knowledge</h1>
    <>
      <h2 className="text-2xl font-semibold mt-8">{data.profile.name}</h2>
      {data.profile.bio && <p className="ds-prose mt-4 whitespace-pre-wrap">{data.profile.bio}</p>}
      <p className="mt-4"><Link className="ds-link" href="/profile">Read the public profile</Link></p>
      {(["article", "project", "gallery"] as const).map((kind) => {
        const items = data.records.filter((item) => item.kind === kind);
        return items.length ? <section key={kind} className="mt-8">
          <h2 className="text-2xl font-semibold">{kind === "article" ? "Articles" : kind === "project" ? "Projects" : "Gallery"}</h2>
          <ul>{items.slice(0, 100).map((item) => <li key={item.id} className="mt-3">
            <a className="ds-link" href={item.url}>{item.title}</a></li>)}</ul>
        </section> : null;
      })}
    </>
  </main>;
}
