"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import CharacterCount from "@tiptap/extension-character-count";
import Placeholder from "@tiptap/extension-placeholder";
import { isValidYoutubeUrl } from "@tiptap/extension-youtube";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MediaLibrary, type MediaAsset } from "@/components/admin/media-library";
import { isSafeHttpUrl, sanitizeDocument, youtubeIdFromUrl, type TiptapDocument } from "@/lib/writing";
import { Attachment, StudioImage, YoutubeVideo } from "@/lib/writing-editor-nodes";

export type AutosaveState = "saved" | "dirty" | "saving" | "offline" | "conflict";

type Props = {
  value: TiptapDocument;
  resetKey: number;
  autosave: AutosaveState;
  onChange(document: TiptapDocument): void;
  onError(message: string): void;
  newsletter?: boolean;
};

function ToolButton({ label, title, children, onClick, active, toggle, disabled, testId }: {
  label: string;
  title: string;
  children: ReactNode;
  onClick(): void;
  active?: boolean;
  toggle?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  return <button type="button" className={`studio-rich-text__button${active ? " is-active" : ""}`}
    aria-label={label} aria-pressed={toggle ? !!active : undefined} title={title} disabled={disabled}
    data-testid={testId} onClick={onClick}>{children}</button>;
}

export function RichTextEditor({ value, resetKey, autosave, onChange, onError, newsletter = false }: Props) {
  const linkDialog = useRef<HTMLDialogElement>(null);
  const videoDialog = useRef<HTMLDialogElement>(null);
  const lastReset = useRef(resetKey);
  const [linkUrl, setLinkUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoCaption, setVideoCaption] = useState("");
  const captionInput = useRef<HTMLInputElement>(null);
  const [, render] = useState(0);
  const refresh = useCallback(() => render((count) => count + 1), []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          protocols: ["http", "https"],
          isAllowedUri: (url, context) => isSafeHttpUrl(url) && context.defaultValidate(url),
        },
      }),
      TableKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      StudioImage,
      Attachment,
      YoutubeVideo,
      CharacterCount,
      Placeholder.configure({ placeholder: "Write the article body. Use the toolbar for headings, lists, media and links." }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: "studio-rich-text__content",
        role: "textbox",
        "aria-label": newsletter ? "Newsletter body" : "Article body",
        "aria-multiline": "true",
        "data-testid": "article-body-editor",
      },
    },
    onUpdate: ({ editor: instance }) => onChange(sanitizeDocument(instance.getJSON() as TiptapDocument)),
    onTransaction: refresh,
    onSelectionUpdate: refresh,
  });

  useEffect(() => {
    if (!editor || lastReset.current === resetKey) return;
    lastReset.current = resetKey;
    editor.commands.setContent(value, { emitUpdate: false });
  }, [editor, resetKey, value]);

  const captionKind = editor?.isActive("image") ? "image" :
    editor?.isActive("youtubeVideo") ? "youtubeVideo" : null;
  const captionValue = captionKind ? String(editor?.getAttributes(captionKind).caption ?? "") : "";

  function run(command: (instance: Editor) => boolean) {
    if (!editor) return;
    command(editor);
  }

  function openLink() {
    setLinkUrl(editor ? String(editor.getAttributes("link").href ?? "") : "");
    linkDialog.current?.showModal();
  }

  function applyLink() {
    if (!isSafeHttpUrl(linkUrl)) {
      onError("Links must use HTTP(S) without credentials or whitespace.");
      return;
    }
    run((instance) => instance.chain().focus().extendMarkRange("link").setLink({ href: linkUrl }).run());
    linkDialog.current?.close();
  }

  function applyVideo() {
    const id = isValidYoutubeUrl(videoUrl) ? youtubeIdFromUrl(videoUrl) : null;
    if (!id) {
      onError("Enter an allowlisted YouTube watch, youtu.be or embed URL with an 11-character video ID.");
      return;
    }
    run((instance) => instance.chain().focus().insertContent({
      type: "youtubeVideo", attrs: { videoId: id, caption: videoCaption.slice(0, 500) },
    }).run());
    setVideoUrl("");
    setVideoCaption("");
    videoDialog.current?.close();
  }

  function insertImage(asset: MediaAsset) {
    run((instance) => instance.chain().focus().insertContent({
      type: "image",
      attrs: {
        assetId: asset.id,
        src: isSafeHttpUrl(asset.url ?? "") ? asset.url : "",
        alt: asset.alt,
        caption: asset.caption,
        width: asset.width,
        height: asset.height,
      },
    }).run());
  }

  function insertAttachment(asset: MediaAsset) {
    run((instance) => instance.chain().focus().insertContent({
      type: "attachment",
      attrs: {
        assetId: asset.id,
        href: isSafeHttpUrl(asset.url ?? "") ? asset.url : "",
        label: asset.alt || `Media asset ${asset.id}`,
      },
    }).run());
  }

  function applyCaption() {
    if (!editor || !captionKind) return;
    const caption = captionInput.current?.value ?? captionValue;
    run((instance) => instance.chain().focus().updateAttributes(captionKind, {
      caption: caption.slice(0, 500),
    }).run());
  }

  const statusLabel = {
    saved: "All changes saved",
    dirty: "Unsaved changes",
    saving: "Saving…",
    offline: "Offline — changes kept in this browser",
    conflict: "Version conflict — review before saving",
  }[autosave];
  const words = editor ? editor.storage.characterCount.words() : 0;
  const characters = editor ? editor.storage.characterCount.characters() : 0;

  return <section className="studio-rich-text" data-testid="rich-text-editor" aria-label="Rich text editor">
    <div className="studio-rich-text__toolbar" role="toolbar" aria-label="Article formatting">
      <div className="studio-rich-text__group" aria-label="Text styles">
        <ToolButton label="H2 heading level 2" title="Heading 2 (Mod+Alt+2)" toggle
          active={editor?.isActive("heading", { level: 2 })} testId="editor-heading-2"
          onClick={() => run((instance) => instance.chain().focus().toggleHeading({ level: 2 }).run())}>H2</ToolButton>
        <ToolButton label="H3 heading level 3" title="Heading 3 (Mod+Alt+3)" toggle
          active={editor?.isActive("heading", { level: 3 })} testId="editor-heading-3"
          onClick={() => run((instance) => instance.chain().focus().toggleHeading({ level: 3 }).run())}>H3</ToolButton>
        <ToolButton label="Bold" title="Bold (Mod+B)" toggle active={editor?.isActive("bold")} testId="editor-bold"
          onClick={() => run((instance) => instance.chain().focus().toggleBold().run())}><strong>B</strong></ToolButton>
        <ToolButton label="Italic" title="Italic (Mod+I)" toggle active={editor?.isActive("italic")} testId="editor-italic"
          onClick={() => run((instance) => instance.chain().focus().toggleItalic().run())}><em>I</em></ToolButton>
        <ToolButton label="Underline" title="Underline (Mod+U)" toggle active={editor?.isActive("underline")} testId="editor-underline"
          onClick={() => run((instance) => instance.chain().focus().toggleUnderline().run())}><u>U</u></ToolButton>
        {!newsletter && <ToolButton label="Strikethrough" title="Strikethrough (Mod+Shift+S)" toggle active={editor?.isActive("strike")}
          testId="editor-strike" onClick={() => run((instance) => instance.chain().focus().toggleStrike().run())}><s>S</s></ToolButton>
        }{!newsletter && <ToolButton label="Inline code </>" title="Inline code (Mod+E)" toggle active={editor?.isActive("code")}
          testId="editor-code" onClick={() => run((instance) => instance.chain().focus().toggleCode().run())}>{"</>"}</ToolButton>}
      </div>
      <div className="studio-rich-text__group" aria-label="Lists and blocks">
        <ToolButton label="UL bulleted list" title="Bulleted list (Mod+Shift+8)" toggle active={editor?.isActive("bulletList")}
          testId="editor-bullet-list" onClick={() => run((instance) => instance.chain().focus().toggleBulletList().run())}>UL</ToolButton>
        <ToolButton label="OL numbered list" title="Numbered list (Mod+Shift+7)" toggle active={editor?.isActive("orderedList")}
          testId="editor-ordered-list" onClick={() => run((instance) => instance.chain().focus().toggleOrderedList().run())}>OL</ToolButton>
        {!newsletter && <ToolButton label="Task list Tasks" title="Task list" toggle active={editor?.isActive("taskList")} testId="editor-task-list"
          onClick={() => run((instance) => instance.chain().focus().toggleTaskList().run())}>Tasks</ToolButton>}
        <ToolButton label="Quote" title="Blockquote (Mod+Shift+B)" toggle active={editor?.isActive("blockquote")}
          testId="editor-quote" onClick={() => run((instance) => instance.chain().focus().toggleBlockquote().run())}>Quote</ToolButton>
        {!newsletter && <ToolButton label="Code block" title="Code block" toggle active={editor?.isActive("codeBlock")}
          testId="editor-code-block" onClick={() => run((instance) => instance.chain().focus().toggleCodeBlock().run())}>Code block</ToolButton>}
        <ToolButton label="Divider" title="Horizontal divider" testId="editor-divider"
          onClick={() => run((instance) => instance.chain().focus().setHorizontalRule().run())}>Divider</ToolButton>
        {!newsletter && <ToolButton label="Table" title="Insert a 3×3 table" testId="editor-table"
          onClick={() => run((instance) => instance.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}>Table</ToolButton>}
      </div>
      <div className="studio-rich-text__group" aria-label="Links and media">
        <ToolButton label="Add or edit link" title="Link" toggle active={editor?.isActive("link")} testId="editor-link"
          onClick={openLink}>Link</ToolButton>
        <span className="studio-rich-text__picker"><MediaLibrary label="Insert image" dialogId="editor-image-library-title" onSelect={insertImage} /></span>
        {!newsletter && <span className="studio-rich-text__picker"><MediaLibrary label="Insert attachment" dialogId="editor-attachment-library-title" onSelect={insertAttachment} /></span>}
        {!newsletter && <ToolButton label="Insert video" title="Allowlisted YouTube embed" testId="editor-youtube"
          onClick={() => videoDialog.current?.showModal()}>Video</ToolButton>}
      </div>
      <div className="studio-rich-text__group" aria-label="History">
        <ToolButton label="Undo" title="Undo (Mod+Z)" testId="editor-undo"
          onClick={() => run((instance) => instance.chain().focus().undo().run())}>Undo</ToolButton>
        <ToolButton label="Redo" title="Redo (Mod+Shift+Z)" testId="editor-redo"
          onClick={() => run((instance) => instance.chain().focus().redo().run())}>Redo</ToolButton>
      </div>
    </div>

    {captionKind && <div className="studio-rich-text__caption" aria-label="Media caption">
      {newsletter && captionKind === "image" && <label className="ds-label">Image alternative text
        <input className="ds-input" maxLength={200} key={String(editor?.getAttributes("image").alt ?? "")}
          defaultValue={String(editor?.getAttributes("image").alt ?? "")}
          onBlur={(event) => run((instance) => instance.chain().focus().updateAttributes("image", { alt: event.target.value }).run())} /></label>}
      <label className="ds-label">Caption for selected {captionKind === "image" ? "image" : "video"}
        <input key={`${captionKind}-${captionValue}`} ref={captionInput} className="ds-input" maxLength={500}
          defaultValue={captionValue} data-testid="editor-caption" onBlur={applyCaption} />
      </label>
      <button type="button" className="ds-button ds-button-secondary" onClick={applyCaption}>Apply caption</button>
    </div>}

    <EditorContent editor={editor} />

    <footer className="studio-rich-text__footer">
      <span role="status" data-testid="autosave-status" data-state={autosave}>{statusLabel}</span>
      <span data-testid="word-count">{words} {words === 1 ? "word" : "words"}</span>
      {newsletter && <span>{characters} characters</span>}
    </footer>

    <dialog ref={linkDialog} aria-labelledby="editor-link-title" className="studio-rich-text__dialog">
      <h3 id="editor-link-title">Add link</h3>
      <label className="ds-label">HTTP(S) URL<input className="ds-input" type="url" maxLength={500} value={linkUrl}
        data-testid="editor-link-url" onChange={(event) => setLinkUrl(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyLink(); } }} /></label>
      <div className="studio-rich-text__dialog-actions">
        <button type="button" className="ds-button ds-button-primary" onClick={applyLink}>Apply link</button>
        <button type="button" className="ds-button ds-button-secondary"
          onClick={() => { run((instance) => instance.chain().focus().extendMarkRange("link").unsetLink().run()); linkDialog.current?.close(); }}>Remove link</button>
        <button type="button" className="ds-button ds-button-secondary" onClick={() => linkDialog.current?.close()}>Cancel</button>
      </div>
    </dialog>

    <dialog ref={videoDialog} aria-labelledby="editor-video-title" className="studio-rich-text__dialog">
      <h3 id="editor-video-title">Embed YouTube video</h3>
      <label className="ds-label">YouTube URL<input className="ds-input" type="url" maxLength={500} value={videoUrl}
        data-testid="editor-video-url" placeholder="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
        onChange={(event) => setVideoUrl(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyVideo(); } }} /></label>
      <label className="ds-label">Caption<input className="ds-input" maxLength={500} value={videoCaption}
        onChange={(event) => setVideoCaption(event.target.value)} /></label>
      <p className="ds-muted text-sm">Only allowlisted YouTube video IDs are accepted. No arbitrary iframe or script is stored.</p>
      <div className="studio-rich-text__dialog-actions">
        <button type="button" className="ds-button ds-button-primary" onClick={applyVideo}>Insert video</button>
        <button type="button" className="ds-button ds-button-secondary" onClick={() => videoDialog.current?.close()}>Cancel</button>
      </div>
    </dialog>
  </section>;
}
