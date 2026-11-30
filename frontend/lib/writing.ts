export type WritingStatus = "draft" | "published" | "archived";

export type TiptapNode = {
  type: string;
  attrs?: Record<string, string | number | boolean>;
  text?: string;
  marks?: { type: string; attrs?: Record<string, string> }[];
  content?: TiptapNode[];
};
export type TiptapDocument = { type: "doc"; content: TiptapNode[] };

export type AdminTaxonomy = {
  id: number;
  profile: number;
  name: string;
  slug: string;
  description: string;
  position: number;
  status: WritingStatus;
  approved: boolean;
  publish_at: string | null;
  revision: number;
};

export type AdminReference = {
  id?: number;
  label: string;
  url: string;
  kind: "source" | "further_reading" | "repository" | "other";
  note: string;
  is_public: boolean;
  position: number;
};

export type AdminArticle = {
  id: number;
  profile: number;
  title: string;
  subtitle: string;
  excerpt: string;
  slug: string;
  category: number;
  tags: number[];
  author: number;
  attached_cover_asset_id: number | null;
  body: TiptapDocument;
  body_schema_version: number;
  plain_text: string;
  safe_html: string;
  reading_time: number;
  headings: { level: number; text: string; id: string }[];
  meta_title: string;
  meta_description: string;
  canonical_url: string;
  noindex: boolean;
  featured: boolean;
  featured_order: number;
  private_note: string;
  status: WritingStatus;
  approved: boolean;
  publish_at: string | null;
  revision: number;
  updated_at: string;
  references: AdminReference[];
};

export type ArticlePage = {
  count: number;
  page: number;
  page_size: number;
  pages: number;
  results: AdminArticle[];
};

export type AdminArticleRevision = {
  id: number;
  revision: number;
  event: string;
  created_at: string;
  title: string;
  slug: string;
  actor: string;
};

export type ArticlePreview = {
  title: string;
  subtitle: string;
  excerpt: string;
  safe_html: string;
  plain_text: string;
  reading_time: number;
  headings: { level: number; text: string; id: string }[];
  references?: AdminReference[];
  published_at?: string | null;
  status?: WritingStatus;
  approved?: boolean;
};

export function emptyDocument(): TiptapDocument {
  return { type: "doc", content: [] };
}

export function sampleDocument(text: string): TiptapDocument {
  return { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] };
}

export function parseDocument(value: string): TiptapDocument {
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || (parsed as { type?: unknown }).type !== "doc") {
    throw new Error("Body must be a Tiptap document with type \"doc\".");
  }
  return parsed as TiptapDocument;
}

/** Best-effort client-side plain text for the publication checklist. */
export function documentPlainText(node: TiptapNode | TiptapDocument): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "image") return String(node.attrs?.alt ?? node.attrs?.caption ?? "");
  if (node.type === "attachment") return String(node.attrs?.label ?? "");
  if (node.type === "youtubeVideo") return String(node.attrs?.caption ?? "");
  if (node.type === "hardBreak" || node.type === "horizontalRule") return "\n";
  return (node.content ?? []).map(documentPlainText).join("");
}

export function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      !/\s/.test(value) && value.length <= 500;
  } catch {
    return false;
  }
}

const EDITOR_TYPES = new Set([
  "paragraph", "heading", "bulletList", "orderedList", "listItem", "taskList", "taskItem", "blockquote",
  "codeBlock", "horizontalRule", "hardBreak", "text", "image", "attachment", "youtubeVideo", "table",
  "tableRow", "tableHeader", "tableCell",
]);
const LEAF_TYPES = new Set(["hardBreak", "horizontalRule", "text", "image", "attachment", "youtubeVideo"]);
const MARKS = new Set(["bold", "italic", "strike", "code", "underline", "link"]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function boundedNumber(value: unknown, max: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max ? value : null;
}

function boundedText(value: unknown, max: number): string {
  return typeof value === "string" && value.length <= max ? value : "";
}

export function youtubeIdFromUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (!["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com"].includes(url.hostname)) return null;
    let candidate = "";
    if (url.hostname === "youtu.be") candidate = url.pathname.split("/")[1] ?? "";
    else if (url.pathname === "/watch") candidate = url.searchParams.get("v") ?? "";
    else candidate = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? "";
    return YOUTUBE_ID.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/** Mirror the backend allowlist before persisting a Tiptap document. */
export function sanitizeDocument(document: TiptapDocument): TiptapDocument {
  function attrsFor(node: TiptapNode): Record<string, string | number | boolean> {
    const source = node.attrs ?? {};
    switch (node.type) {
      case "heading": {
        const level = boundedNumber(source.level, 3);
        return level && level <= 3 ? { level } : { level: 2 };
      }
      case "codeBlock": {
        const language = boundedText(source.language, 30);
        return /^[a-zA-Z0-9+#._-]*$/.test(language) ? (language ? { language } : {}) : {};
      }
      case "image": {
        const assetId = boundedNumber(source.assetId, 10 ** 9);
        const clean: Record<string, string | number | boolean> = { assetId: assetId ?? 0 };
        if (typeof source.src === "string" && isSafeHttpUrl(source.src)) clean.src = source.src;
        clean.alt = boundedText(source.alt, 200);
        clean.caption = boundedText(source.caption, 500);
        if (typeof source.title === "string") clean.title = boundedText(source.title, 200);
        for (const key of ["width", "height"] as const) {
          const value = boundedNumber(source[key], 4000);
          if (value) clean[key] = value;
        }
        return clean;
      }
      case "attachment": {
        const assetId = boundedNumber(source.assetId, 10 ** 9);
        const clean: Record<string, string | number | boolean> = { assetId: assetId ?? 0 };
        if (typeof source.href === "string" && isSafeHttpUrl(source.href)) clean.href = source.href;
        clean.label = boundedText(source.label, 200);
        if (typeof source.mimeType === "string") clean.mimeType = boundedText(source.mimeType, 100);
        if (typeof source.size === "number" && Number.isInteger(source.size) && source.size >= 0 && source.size <= 8 * 1024 * 1024) clean.size = source.size;
        return clean;
      }
      case "youtubeVideo": {
        const candidate = typeof source.videoId === "string" ? source.videoId :
          typeof source.src === "string" ? youtubeIdFromUrl(source.src) : null;
        const clean: Record<string, string | number | boolean> = { videoId: candidate && YOUTUBE_ID.test(candidate) ? candidate : "" };
        if (typeof source.caption === "string") clean.caption = boundedText(source.caption, 500);
        return clean;
      }
      case "taskItem":
        return source.checked === true ? { checked: true } : {};
      case "tableCell":
      case "tableHeader": {
        const clean: Record<string, string | number | boolean> = {};
        for (const key of ["colspan", "rowspan"] as const) {
          const value = boundedNumber(source[key], 10);
          if (value) clean[key] = value;
        }
        return clean;
      }
      default:
        return {};
    }
  }

  function cleanNode(node: TiptapNode): TiptapNode | null {
    if (!node || typeof node !== "object" || !EDITOR_TYPES.has(node.type)) return null;
    const clean: TiptapNode = { type: node.type };
    if (LEAF_TYPES.has(node.type)) clean.attrs = attrsFor(node);
    else clean.attrs = attrsFor(node);
    if (node.type === "text") {
      clean.text = typeof node.text === "string" ? node.text : "";
      const marks = Array.isArray(node.marks) ? node.marks : [];
      clean.marks = marks.flatMap((mark) => {
        if (!mark || !MARKS.has(mark.type)) return [];
        if (mark.type === "link") {
          const href = mark.attrs?.href;
          return typeof href === "string" && isSafeHttpUrl(href) ? [{ type: "link", attrs: { href } }] : [];
        }
        return [{ type: mark.type }];
      });
      return clean;
    }
    if (!LEAF_TYPES.has(node.type)) {
      const children = Array.isArray(node.content) ? node.content : [];
      clean.content = children.map(cleanNode).filter((child): child is TiptapNode => child !== null);
    }
    return clean;
  }

  return {
    type: "doc",
    content: (Array.isArray(document.content) ? document.content : [])
      .map(cleanNode)
      .filter((node): node is TiptapNode => node !== null),
  };
}
