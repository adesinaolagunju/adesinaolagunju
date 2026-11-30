import { canonical } from "@/lib/seo";
import { headers, xml } from "@/lib/discovery";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const entries = ["pages", "articles", "projects", "gallery"].map((name) =>
    `<sitemap><loc>${xml(canonical(`/sitemaps/${name}.xml`))}</loc></sitemap>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</sitemapindex>`,
    { headers: { ...headers, "Content-Type": "application/xml; charset=utf-8" } });
}
