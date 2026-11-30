"""Canonical Tiptap JSON validation and safe server-side rendering.

The stored document is the source of truth. HTML is always regenerated here and
never accepted from a client, so unknown nodes, marks, attributes and URLs are
rejected before persistence. Media URLs are canonicalised against registered
assets in ``article_services`` before this module validates the document.
"""
import html
import math
import re
from urllib.parse import urlsplit

from django.core.exceptions import ValidationError
from django.utils.text import slugify

TIPTAP_SCHEMA_VERSION = 1
MAX_NODES = 500
MAX_DEPTH = 12
MAX_TEXT_CHARS = 80000
MAX_TEXT_NODE_CHARS = 5000
MAX_LABEL_CHARS = 200
MAX_CAPTION_CHARS = 500
MAX_URL_CHARS = 500

ALLOWED_CHILDREN = {
    'doc': {'paragraph', 'heading', 'bulletList', 'orderedList', 'taskList', 'blockquote', 'codeBlock',
            'horizontalRule', 'image', 'attachment', 'youtubeVideo', 'table'},
    'paragraph': {'text', 'hardBreak', 'attachment'},
    'heading': {'text', 'hardBreak'},
    'bulletList': {'listItem'},
    'orderedList': {'listItem'},
    'listItem': {'paragraph', 'bulletList', 'orderedList'},
    'taskList': {'taskItem'},
    'taskItem': {'paragraph', 'bulletList', 'orderedList', 'taskList'},
    'blockquote': {'paragraph', 'bulletList', 'orderedList', 'taskList', 'codeBlock'},
    'codeBlock': {'text', 'hardBreak'},
    'table': {'tableRow'},
    'tableRow': {'tableHeader', 'tableCell'},
    'tableHeader': {'paragraph', 'bulletList', 'orderedList'},
    'tableCell': {'paragraph', 'bulletList', 'orderedList'},
    'text': set(),
    'hardBreak': set(),
    'horizontalRule': set(),
    'image': set(),
    'attachment': set(),
    'youtubeVideo': set(),
}
LEAF_NODES = {'text', 'hardBreak', 'horizontalRule', 'image', 'attachment', 'youtubeVideo'}
ALLOWED_MARKS = {'bold', 'italic', 'strike', 'code', 'underline', 'link'}
_LANGUAGE = re.compile(r'^[a-zA-Z0-9+#._-]{1,30}$')
_YOUTUBE_ID = re.compile(r'^[A-Za-z0-9_-]{11}$')
_MIME = re.compile(r'^[a-zA-Z0-9.+/-]{1,100}$')


def _safe_url(value):
    if not isinstance(value, str) or not value or any(char.isspace() or ord(char) < 32 for char in value):
        raise ValidationError('A link URL is invalid.')
    try:
        parsed = urlsplit(value)
    except ValueError:
        raise ValidationError('A link URL is invalid.') from None
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
        raise ValidationError('Links must use HTTP(S) and may not contain credentials.')
    if len(value) > MAX_URL_CHARS:
        raise ValidationError('A link URL is too long.')
    return value


def _string(value, label, limit, *, required=False):
    if value is None:
        value = ''
    if not isinstance(value, str) or len(value) > limit:
        raise ValidationError(f'{label} is invalid or too long.')
    if required and not value.strip():
        raise ValidationError(f'{label} is required.')
    return value


def _positive_int(value, label, *, default=None, maximum=10 ** 9):
    if value is None and default is not None:
        return default
    if isinstance(value, bool) or not isinstance(value, int) or value < 1 or value > maximum:
        raise ValidationError(f'{label} is invalid.')
    return value


def _attrs(node_type, value):
    if value in (None, {}):
        return {}
    if not isinstance(value, dict):
        raise ValidationError(f'Unsupported attributes on {node_type}.')
    if node_type == 'heading':
        level = value.get('level')
        if isinstance(level, bool) or not isinstance(level, int) or level not in (1, 2, 3):
            raise ValidationError('Heading levels must be 1, 2 or 3.')
        if set(value) - {'level'}:
            raise ValidationError('Unsupported heading attributes.')
        return {'level': level}
    if node_type == 'codeBlock':
        if set(value) - {'language'}:
            raise ValidationError('Unsupported code attributes.')
        language = value.get('language', '')
        if not isinstance(language, str) or (language and not _LANGUAGE.fullmatch(language)):
            raise ValidationError('A code language is invalid.')
        return {'language': language} if language else {}
    if node_type == 'image':
        if set(value) - {'src', 'alt', 'caption', 'title', 'assetId', 'width', 'height'}:
            raise ValidationError('Unsupported image attributes.')
        clean = {
            'src': _safe_url(value.get('src')),
            'assetId': _positive_int(value.get('assetId'), 'An image asset'),
            'alt': _string(value.get('alt'), 'Image alt text', MAX_LABEL_CHARS),
            'caption': _string(value.get('caption'), 'Image caption', MAX_CAPTION_CHARS),
        }
        if 'title' in value:
            clean['title'] = _string(value.get('title'), 'Image title', MAX_LABEL_CHARS)
        if 'width' in value:
            clean['width'] = _positive_int(value.get('width'), 'Image width', maximum=4000)
        if 'height' in value:
            clean['height'] = _positive_int(value.get('height'), 'Image height', maximum=4000)
        return clean
    if node_type == 'attachment':
        if set(value) - {'href', 'label', 'assetId', 'mimeType', 'size'}:
            raise ValidationError('Unsupported attachment attributes.')
        clean = {
            'href': _safe_url(value.get('href')),
            'assetId': _positive_int(value.get('assetId'), 'An attachment asset'),
            'label': _string(value.get('label'), 'Attachment label', MAX_LABEL_CHARS, required=True),
        }
        if 'mimeType' in value:
            mime = _string(value.get('mimeType'), 'Attachment MIME type', 100)
            if mime and not _MIME.fullmatch(mime):
                raise ValidationError('An attachment MIME type is invalid.')
            clean['mimeType'] = mime
        if 'size' in value:
            size = value.get('size')
            if isinstance(size, bool) or not isinstance(size, int) or size < 0 or size > 8 * 1024 * 1024:
                raise ValidationError('Attachment size is invalid.')
            clean['size'] = size
        return clean
    if node_type == 'youtubeVideo':
        if set(value) - {'videoId', 'caption'}:
            raise ValidationError('Unsupported video attributes.')
        video_id = value.get('videoId')
        if not isinstance(video_id, str) or not _YOUTUBE_ID.fullmatch(video_id):
            raise ValidationError('Only allowlisted YouTube videos are supported.')
        clean = {'videoId': video_id}
        if 'caption' in value:
            clean['caption'] = _string(value.get('caption'), 'Video caption', MAX_CAPTION_CHARS)
        return clean
    if node_type == 'taskItem':
        if set(value) - {'checked'}:
            raise ValidationError('Unsupported task attributes.')
        checked = value.get('checked', False)
        if not isinstance(checked, bool):
            raise ValidationError('A task checked state is invalid.')
        return {'checked': checked} if checked else {}
    if node_type in ('tableCell', 'tableHeader'):
        if set(value) - {'colspan', 'rowspan'}:
            raise ValidationError('Unsupported table cell attributes.')
        clean = {}
        for key in ('colspan', 'rowspan'):
            if key in value:
                clean[key] = _positive_int(value.get(key), f'A table {key}', default=1, maximum=10)
                if clean[key] == 1 and value.get(key) != 1:
                    raise ValidationError(f'A table {key} is invalid.')
        return clean
    raise ValidationError(f'Unsupported attributes on {node_type}.')


def _marks(value):
    if value in (None, []):
        return []
    if not isinstance(value, list) or len(value) > 4:
        raise ValidationError('A text node has too many marks.')
    result = []
    for mark in value:
        if not isinstance(mark, dict) or mark.get('type') not in ALLOWED_MARKS:
            raise ValidationError('Unsupported rich-text mark.')
        kind = mark['type']
        attrs = mark.get('attrs', {})
        if kind == 'link':
            if not isinstance(attrs, dict) or set(attrs) != {'href'}:
                raise ValidationError('A link mark needs only a URL.')
            result.append({'type': 'link', 'attrs': {'href': _safe_url(attrs['href'])}})
        elif attrs:
            raise ValidationError('Unsupported mark attributes.')
        else:
            result.append({'type': kind})
    return result


def _normalize_nodes(nodes, parent, depth, counters):
    if not isinstance(nodes, list):
        raise ValidationError('Rich-text content must be a list of nodes.')
    result = []
    for node in nodes:
        if not isinstance(node, dict):
            raise ValidationError('A rich-text node must be an object.')
        kind = node.get('type')
        if kind not in ALLOWED_CHILDREN:
            raise ValidationError(f'Unsupported rich-text node: {kind}.')
        if kind not in ALLOWED_CHILDREN[parent]:
            raise ValidationError(f'{kind} cannot appear inside {parent}.')
        counters['nodes'] += 1
        if counters['nodes'] > MAX_NODES or depth > MAX_DEPTH:
            raise ValidationError('The article body is too large or too deeply nested.')
        clean = {'type': kind, 'attrs': _attrs(kind, node.get('attrs'))}
        if kind == 'text':
            text = node.get('text')
            if not isinstance(text, str) or len(text) > MAX_TEXT_NODE_CHARS:
                raise ValidationError('A text node is invalid or too long.')
            counters['text'] += len(text)
            if counters['text'] > MAX_TEXT_CHARS:
                raise ValidationError('The article body is too long.')
            clean['text'] = text
            clean['marks'] = _marks(node.get('marks'))
        else:
            if kind in LEAF_NODES and node.get('content') not in (None, []):
                raise ValidationError(f'{kind} cannot contain other nodes.')
            if kind not in LEAF_NODES:
                clean['content'] = _normalize_nodes(node.get('content', []), kind, depth + 1, counters)
        result.append(clean)
    return result


def validate_tiptap(document, *, label='Body', schema_version=TIPTAP_SCHEMA_VERSION):
    """Return a canonical, allowlisted Tiptap document or raise ValidationError."""
    if schema_version != TIPTAP_SCHEMA_VERSION:
        raise ValidationError(f'{label} schema version is not supported.')
    if not isinstance(document, dict) or document.get('type') != 'doc':
        raise ValidationError(f'{label} must be a Tiptap doc.')
    if set(document) - {'type', 'content', 'attrs'}:
        raise ValidationError(f'{label} contains unsupported fields.')
    _attrs('doc', document.get('attrs'))
    counters = {'nodes': 0, 'text': 0}
    content = _normalize_nodes(document.get('content', []), 'doc', 0, counters)
    return {'type': 'doc', 'content': content}


def _node_text(nodes):
    parts = []
    for node in nodes:
        kind = node['type']
        if kind == 'text':
            parts.append(node['text'])
        elif kind == 'hardBreak':
            parts.append(' ')
        elif kind == 'image':
            attrs = node.get('attrs', {})
            parts.append(attrs.get('alt') or attrs.get('caption') or '')
        elif kind == 'attachment':
            parts.append(node.get('attrs', {}).get('label', ''))
        elif kind == 'youtubeVideo':
            parts.append(node.get('attrs', {}).get('caption', ''))
        else:
            parts.append(_node_text(node.get('content', [])))
    return ''.join(parts)


def _inline_html(node):
    value = html.escape(node['text'], quote=False)
    for mark in reversed(node.get('marks', [])):
        kind = mark['type']
        if kind == 'bold':
            value = f'<strong>{value}</strong>'
        elif kind == 'italic':
            value = f'<em>{value}</em>'
        elif kind == 'strike':
            value = f'<s>{value}</s>'
        elif kind == 'underline':
            value = f'<u>{value}</u>'
        elif kind == 'code':
            value = f'<code>{value}</code>'
        elif kind == 'link':
            url = html.escape(mark['attrs']['href'], quote=True)
            value = f'<a href="{url}" target="_blank" rel="noopener noreferrer">{value}</a>'
    return value


def _cell_attrs(node):
    attrs = node.get('attrs', {})
    parts = []
    for key in ('colspan', 'rowspan'):
        if key in attrs:
            parts.append(f' {key}="{int(attrs[key])}"')
    return ''.join(parts)


def _table_html(nodes, render):
    rows = []
    for row in nodes:
        cells = []
        for cell in row.get('content', []):
            tag = 'th' if cell['type'] == 'tableHeader' else 'td'
            cells.append(f'<{tag}{_cell_attrs(cell)}>{render(cell.get('content', []))}</{tag}>')
        header = any(cell['type'] == 'tableHeader' for cell in row.get('content', []))
        rows.append((f'<tr>{"".join(cells)}</tr>', header))
    head = ''.join(row for row, header in rows if header)
    body = ''.join(row for row, header in rows if not header)
    output = '<table>'
    if head:
        output += f'<thead>{head}</thead>'
    if body:
        output += f'<tbody>{body}</tbody>'
    return output + '</table>'


def render_tiptap(document, *, schema_version=TIPTAP_SCHEMA_VERSION):
    """Derive safe HTML, plain text, reading time and headings from a doc."""
    clean = validate_tiptap(document, schema_version=schema_version)
    headings = []
    used_ids = set()
    plain_parts = []

    def heading_id(text):
        base = slugify(text)[:80] or 'section'
        candidate = base
        suffix = 2
        while candidate in used_ids:
            candidate = f'{base}-{suffix}'
            suffix += 1
        used_ids.add(candidate)
        return candidate

    def render(nodes):
        output = []
        for node in nodes:
            kind = node['type']
            attrs = node.get('attrs', {})
            if kind == 'text':
                output.append(_inline_html(node))
                plain_parts.append(node['text'])
                continue
            if kind == 'hardBreak':
                output.append('<br>')
                plain_parts.append('\n')
                continue
            if kind == 'horizontalRule':
                output.append('<hr>')
                plain_parts.append('\n')
                continue
            if kind == 'image':
                src = html.escape(attrs['src'], quote=True)
                alt = html.escape(attrs.get('alt', ''), quote=True)
                dimensions = ''
                for key in ('width', 'height'):
                    if key in attrs:
                        dimensions += f' {key}="{int(attrs[key])}"'
                image = f'<img src="{src}" alt="{alt}" loading="lazy"{dimensions}>'
                caption = html.escape(attrs.get('caption', ''))
                output.append(f'<figure>{image}<figcaption>{caption}</figcaption></figure>' if caption
                              else f'<figure>{image}</figure>')
                plain_parts.append(attrs.get('alt') or attrs.get('caption') or '')
                continue
            if kind == 'attachment':
                href = html.escape(attrs['href'], quote=True)
                label = html.escape(attrs['label'])
                output.append(f'<a class="article-attachment" href="{href}" rel="noopener noreferrer" download>{label}</a>')
                plain_parts.append(attrs['label'])
                continue
            if kind == 'youtubeVideo':
                video_id = html.escape(attrs['videoId'], quote=True)
                caption = html.escape(attrs.get('caption', ''))
                iframe = (f'<iframe src="https://www.youtube-nocookie.com/embed/{video_id}" '
                          'title="Embedded video" loading="lazy" allow="encrypted-media; picture-in-picture" '
                          'allowfullscreen></iframe>')
                output.append(f'<div class="article-video">{iframe}</div>' if not caption else
                              f'<figure class="article-video">{iframe}<figcaption>{caption}</figcaption></figure>')
                plain_parts.append(attrs.get('caption') or 'Video')
                continue
            if kind == 'table':
                output.append(_table_html(node.get('content', []), render))
                plain_parts.append('\n')
                continue

            children = render(node.get('content', []))
            if kind == 'paragraph':
                output.append(f'<p>{children}</p>')
                plain_parts.append('\n')
            elif kind == 'heading':
                level = attrs.get('level', 2)
                text = _node_text(node.get('content', []))
                identifier = heading_id(text.strip()[:MAX_LABEL_CHARS])
                headings.append({'level': level, 'text': text.strip()[:MAX_LABEL_CHARS], 'id': identifier})
                output.append(f'<h{level} id="{html.escape(identifier, quote=True)}">{children}</h{level}>')
                plain_parts.append('\n')
            elif kind in ('bulletList', 'orderedList'):
                tag = 'ul' if kind == 'bulletList' else 'ol'
                output.append(f'<{tag}>{children}</{tag}>')
                plain_parts.append('\n')
            elif kind == 'taskList':
                output.append(f'<ul class="task-list">{children}</ul>')
                plain_parts.append('\n')
            elif kind in ('listItem', 'taskItem'):
                checked = ' data-checked="true"' if kind == 'taskItem' and attrs.get('checked') else ''
                output.append(f'<li{checked}>{children}</li>')
                plain_parts.append('\n')
            elif kind == 'blockquote':
                output.append(f'<blockquote>{children}</blockquote>')
                plain_parts.append('\n')
            elif kind == 'codeBlock':
                language = attrs.get('language', '')
                klass = f' class="language-{html.escape(language, quote=True)}"' if language else ''
                output.append(f'<pre><code{klass}>{children}</code></pre>')
                plain_parts.append('\n')
        return ''.join(output)

    safe_html = render(clean['content'])
    plain_text = re.sub(r'\n{3,}', '\n\n', ''.join(plain_parts)).strip()
    words = len(plain_text.split())
    return {
        'body': clean,
        'plain_text': plain_text,
        'safe_html': safe_html,
        'reading_time': max(1, math.ceil(words / 200)) if words else 0,
        'headings': headings,
    }


def empty_document():
    return {'type': 'doc', 'content': []}
