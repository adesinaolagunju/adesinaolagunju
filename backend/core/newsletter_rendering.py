"""Canonical newsletter body rendering; never trust client-supplied HTML or media URLs."""
import copy
import html

from django.core.exceptions import ValidationError

from .article_services import canonicalize_body_media
from .rich_text import render_tiptap
from .media_services import public_url
from .portfolio_services import resolve_asset
from .models import MediaUsage


def render_campaign_body(document, cover_asset_id=None, cover_alt=''):
    allowed = {'doc', 'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem',
               'blockquote', 'horizontalRule', 'image', 'text', 'hardBreak'}

    def check(node):
        if not isinstance(node, dict) or node.get('type') not in allowed:
            raise ValidationError('Unsupported newsletter content.')
        if node.get('type') == 'image' and not (node.get('attrs') or {}).get('alt', '').strip():
            raise ValidationError('Image alternative text is required.')
        for child in node.get('content', []):
            check(child)

    check(document)
    canonical, _ = canonicalize_body_media(copy.deepcopy(document))
    rendered = render_tiptap(canonical)
    body_html = rendered['safe_html']
    body_html = body_html.replace('<p>', '<p style="line-height:1.6;margin:0 0 16px">')
    body_html = body_html.replace('<img ', '<img style="max-width:100%;height:auto" ')
    plain = rendered['plain_text']
    links = []

    def collect_links(node):
        for mark in node.get('marks', []):
            if mark['type'] == 'link' and mark['attrs']['href'] not in links:
                links.append(mark['attrs']['href'])
        for child in node.get('content', []):
            collect_links(child)

    collect_links(rendered['body'])
    if links:
        plain += '\n\nLinks:\n' + '\n'.join(links)
    if cover_asset_id:
        if not cover_alt.strip():
            raise ValidationError('Cover image alternative text is required.')
        asset = resolve_asset(cover_asset_id, public_required=True)
        url = public_url(asset)
        if not url:
            raise ValidationError('Cover image must be a ready public asset.')
        body_html = f'<img style="max-width:100%;height:auto" src="{html.escape(url, quote=True)}" alt="{html.escape(cover_alt, quote=True)}">' + body_html
        plain = f'{cover_alt}\n\n{plain}'
    return {'document': rendered['body'], 'html': body_html, 'text': plain}


def sync_campaign_media(campaign):
    MediaUsage.objects.filter(content_type=campaign._meta.label_lower, object_id=campaign.pk,
                              role__in=['newsletter-image', 'newsletter-cover']).delete()
    specs = []
    if campaign.rich_body:
        _, body_specs = canonicalize_body_media(copy.deepcopy(campaign.rich_body))
        specs.extend((asset_id, 'newsletter-image') for asset_id, _ in body_specs)
    if campaign.cover_asset_id:
        resolve_asset(campaign.cover_asset_id, public_required=True)
        specs.append((campaign.cover_asset_id, 'newsletter-cover'))
    for asset_id, role in sorted(set(specs)):
        MediaUsage.objects.create(asset_id=asset_id, content_type=campaign._meta.label_lower, object_id=campaign.pk, role=role)
