"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import Image from "@tiptap/extension-image";

/** Image node with the asset binding and caption fields the backend requires. */
export const StudioImage = Image.extend({
  addAttributes() {
    return {
      ...(this.parent?.() ?? {}),
      assetId: {
        default: null,
        parseHTML: (element) => {
          const value = element.getAttribute("data-asset-id");
          const parsed = value ? Number(value) : 0;
          return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
        },
        renderHTML: (attributes) => attributes.assetId ? { "data-asset-id": String(attributes.assetId) } : {},
      },
      caption: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-caption") ?? "",
        renderHTML: (attributes) => attributes.caption ? { "data-caption": String(attributes.caption) } : {},
      },
    };
  },
});

/** Downloadable media-library reference. Only canonical URLs are stored. */
export const Attachment = Node.create({
  name: "attachment",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      href: { default: "" },
      label: { default: "" },
      assetId: {
        default: null,
        parseHTML: (element) => Number(element.getAttribute("data-asset-id")) || null,
        renderHTML: (attributes) => attributes.assetId ? { "data-asset-id": String(attributes.assetId) } : {},
      },
      mimeType: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-mime-type") ?? "",
        renderHTML: (attributes) => attributes.mimeType ? { "data-mime-type": String(attributes.mimeType) } : {},
      },
      size: {
        default: null,
        parseHTML: (element) => Number(element.getAttribute("data-size")) || null,
        renderHTML: (attributes) => attributes.size ? { "data-size": String(attributes.size) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "a[data-editor-attachment]" }];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ["a", mergeAttributes(HTMLAttributes, {
      "data-editor-attachment": "",
      class: "article-attachment",
      rel: "noopener noreferrer",
      download: "",
    }), node.attrs.label || "Attachment"];
  },
});

/**
 * Deliberately renders a plain placeholder in the editor. Public HTML is built
 * from the validated video id on the server, never from an arbitrary iframe.
 */
export const YoutubeVideo = Node.create({
  name: "youtubeVideo",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      videoId: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-video-id") ?? "",
        renderHTML: (attributes) => ({ "data-video-id": String(attributes.videoId ?? "") }),
      },
      caption: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-caption") ?? "",
        renderHTML: (attributes) => attributes.caption ? { "data-caption": String(attributes.caption) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-editor-youtube]" }];
  },

  renderHTML({ HTMLAttributes, node }) {
    return ["div", mergeAttributes(HTMLAttributes, {
      "data-editor-youtube": "",
      class: "article-video",
      title: "Allowlisted YouTube embed",
    }), `YouTube video: ${node.attrs.videoId || "unset"}`];
  },
});
