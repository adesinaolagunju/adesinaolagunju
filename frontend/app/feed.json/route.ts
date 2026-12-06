import { canonical } from "@/lib/seo";
import { discoveryFailure, headers, readDiscovery } from "@/lib/discovery";

export async function GET() {
  const read = await readDiscovery();
  if (!read.ok) return discoveryFailure(read, "Feed unavailable");
  const data = read.data;
  return Response.json({ version: "https://jsonfeed.org/version/1.1", title: data.profile.name,
    home_page_url: canonical("/"), feed_url: canonical("/feed.json"),
    items: data.records.filter((item) => item.kind === "article").slice(0, 100).map((item) =>
      ({ id: item.id, url: item.url, title: item.title, content_text: item.summary,
        date_published: item.published, date_modified: item.updated })) },
  { headers: { ...headers, "Content-Type": "application/feed+json; charset=utf-8" } });
}
