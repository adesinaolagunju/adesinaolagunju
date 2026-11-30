import { canonical } from "@/lib/seo";
import { discovery, headers } from "@/lib/discovery";

export async function GET() {
  const data = await discovery();
  if (!data) return Response.json({ error: "Feed unavailable" }, { status: 503, headers });
  return Response.json({ version: "https://jsonfeed.org/version/1.1", title: data.profile.name,
    home_page_url: canonical("/"), feed_url: canonical("/feed.json"),
    items: data.records.filter((item) => item.kind === "article").slice(0, 100).map((item) =>
      ({ id: item.id, url: item.url, title: item.title, content_text: item.summary,
        date_published: item.published, date_modified: item.updated })) },
  { headers: { ...headers, "Content-Type": "application/feed+json; charset=utf-8" } });
}
