from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from .media_services import public_url
from .models import (Article, ArticleRevision, Category, ContentAudit, MediaUsage, Reference, SiteProfile, Tag,
                     validate_http_url)
from .portfolio_services import require_editor, resolve_asset
from .rich_text import TIPTAP_SCHEMA_VERSION, empty_document, render_tiptap


class RevisionConflict(Exception):
    pass


class SlugConflict(Exception):
    pass


def safe_url(value, *, required=False):
    """Return a bounded HTTP(S) URL without whitespace, controls or credentials."""
    if not value:
        if required:
            raise ValidationError('A URL is required.')
        return ''
    if not isinstance(value, str) or len(value) > 500:
        raise ValidationError('A URL is invalid.')
    if any(char.isspace() or ord(char) < 32 for char in value):
        raise ValidationError('A URL contains invalid characters.')
    try:
        return validate_http_url(value, 'The URL')
    except ValidationError:
        raise ValidationError('Use an HTTP(S) URL without credentials.') from None


BODY_IMAGE_ROLE = 'body-image'
BODY_ATTACHMENT_ROLE = 'body-attachment'


def canonicalize_body_media(document):
    """Bind inline media to registered public assets and return usage specs.

    Client-supplied media URLs are discarded. Every image or attachment must
    reference a ready public media asset; its delivery URL is regenerated here.
    """
    if not isinstance(document, dict):
        raise ValidationError('The article body must be a Tiptap document.')
    clean = dict(document)
    specs = []

    def walk(nodes):
        for node in nodes or []:
            if not isinstance(node, dict):
                continue
            kind = node.get('type')
            if kind in ('image', 'attachment'):
                attrs = dict(node.get('attrs') or {})
                asset_id = attrs.get('assetId')
                if isinstance(asset_id, bool) or not isinstance(asset_id, int) or asset_id < 1:
                    raise ValidationError('Inline media must reference a media library asset.')
                asset = resolve_asset(asset_id, public_required=True)
                url = public_url(asset)
                if not url:
                    raise ValidationError('Inline media must use a ready public asset.')
                attrs['src' if kind == 'image' else 'href'] = url
                attrs['assetId'] = asset.pk
                node['attrs'] = attrs
                specs.append((asset.pk, BODY_IMAGE_ROLE if kind == 'image' else BODY_ATTACHMENT_ROLE))
            walk(node.get('content'))

    walk(clean.get('content'))
    return clean, specs


def sync_body_media(article, specs):
    """Replace inline media usage inside the caller's transaction."""
    roles = [BODY_IMAGE_ROLE, BODY_ATTACHMENT_ROLE]
    MediaUsage.objects.filter(content_type=article._meta.label_lower, object_id=article.pk, role__in=roles).delete()
    for asset_id, role in sorted(set(specs)):
        MediaUsage.objects.create(asset_id=asset_id, content_type=article._meta.label_lower,
                                  object_id=article.pk, role=role)


ARTICLE_FIELDS = {
    'title', 'subtitle', 'excerpt', 'slug', 'category', 'author', 'body', 'body_schema_version',
    'meta_title', 'meta_description', 'canonical_url', 'noindex', 'featured', 'featured_order', 'private_note',
    'status', 'publish_at',
}
TAXONOMY_FIELDS = {'name', 'slug', 'description', 'position', 'status', 'publish_at'}
DERIVED_FIELDS = {'plain_text', 'safe_html', 'reading_time', 'headings', 'revision', 'updated_at', 'created_at'}


def clean_instance(instance):
    try:
        instance.full_clean()
    except ValidationError:
        raise ValidationError('Invalid article content.') from None


def public_article(item):
    if not item:
        return False
    return (item.status == 'published' and item.publish_at
            and item.publish_at <= timezone.now())


def audit(actor, item, event):
    ContentAudit.objects.create(actor=actor, profile=item.profile, event=event, revision=item.revision,
                                entity_type=item._meta.model_name, entity_id=item.pk)


def check_slug(model, profile, slug, *, item=None):
    if model.objects.filter(profile=profile, slug=slug).exclude(pk=item.pk if item else None).exists():
        raise SlugConflict


def validate_relations(profile, values):
    category = values.get('category')
    if category is not None and (not hasattr(category, 'profile_id') or category.profile_id != profile.pk):
        raise ValidationError('The category must belong to the same profile.')
    tags = values.get('tags')
    if tags is not None:
        for tag in tags:
            if not hasattr(tag, 'profile_id') or tag.profile_id != profile.pk:
                raise ValidationError('Tags must belong to the same profile.')
    author = values.get('author')
    if author is not None and not hasattr(author, 'pk'):
        author = get_user_model().objects.filter(pk=author, is_active=True).first()
        if not author:
            raise ValidationError('Choose an active author.')
        values['author'] = author
    if 'canonical_url' in values:
        try:
            values['canonical_url'] = safe_url(values['canonical_url'])
        except ValidationError as exc:
            raise ValidationError(exc.messages[0]) from None


def _entry_values(entry, allowed, label):
    if not isinstance(entry, dict):
        raise ValidationError(f'{label} must be an object.')
    if not set(entry).issubset(allowed):
        raise ValidationError(f'{label} contains unsupported fields.')
    return entry


def sync_references(article, entries):
    allowed = {'id', 'label', 'url', 'kind', 'note', 'is_public', 'position'}
    keep = []
    for index, entry in enumerate(entries, 1):
        entry = _entry_values(entry, allowed, f'Reference {index}')
        reference = None
        if entry.get('id'):
            reference = Reference.objects.filter(pk=entry['id'], article=article).first()
            if not reference:
                raise ValidationError(f'Reference {index} does not belong to this article.')
        else:
            reference = Reference(article=article)
        for key, value in entry.items():
            if key != 'id':
                setattr(reference, key, value)
        try:
            safe_url(reference.url, required=True)
        except ValidationError as exc:
            raise ValidationError(exc.messages[0]) from None
        clean_instance(reference)
        reference.save()
        keep.append(reference.pk)
    Reference.objects.filter(article=article).exclude(pk__in=keep).delete()


@transaction.atomic
def set_article_cover(article, asset, *, public_required):
    asset = resolve_asset(asset, public_required=public_required)
    content_type = article._meta.label_lower
    MediaUsage.objects.filter(content_type=content_type, object_id=article.pk, role='cover').delete()
    article.cover = asset
    article.save(update_fields=['cover', 'updated_at'])
    if asset:
        MediaUsage.objects.create(asset=asset, content_type=content_type, object_id=article.pk, role='cover')


def snapshot(article, actor, event):
    tag_slugs = list(article.tags.order_by('slug').values_list('slug', flat=True))
    ArticleRevision.objects.create(
        article=article, revision=article.revision, actor=actor, event=event, title=article.title,
        subtitle=article.subtitle, excerpt=article.excerpt, slug=article.slug, author=article.author,
        cover=article.cover, category_name=article.category.name, category_slug=article.category.slug,
        tag_slugs=tag_slugs, body=article.body, body_schema_version=article.body_schema_version,
        plain_text=article.plain_text, safe_html=article.safe_html, reading_time=article.reading_time,
        headings=article.headings, meta_title=article.meta_title, meta_description=article.meta_description,
        canonical_url=article.canonical_url, noindex=article.noindex, featured=article.featured,
        featured_order=article.featured_order,
    )


@transaction.atomic
def save_article(*, profile, actor, values, item=None, expected_revision=None, event=None):
    require_editor(actor)
    values = dict(values)
    if 'profile' in values and values['profile'].pk != profile.pk:
        raise ValidationError('Profile cannot be changed.')
    values.pop('profile', None)
    for field in DERIVED_FIELDS:
        values.pop(field, None)
    tags = values.pop('tags', None)
    references = values.pop('references', None)
    cover_present = 'cover_asset_id' in values
    cover_asset = values.pop('cover_asset_id', None)
    if not set(values).issubset(ARTICLE_FIELDS):
        raise ValidationError('Unsupported article fields were supplied.')
    validate_relations(profile, values)

    created = item is None
    if created:
        values.setdefault('author', actor)
        values.setdefault('body', empty_document())
        values.setdefault('body_schema_version', TIPTAP_SCHEMA_VERSION)
        item = Article(owner=actor, profile=profile, **values)
    else:
        # Lock the row and compare against the stored revision: two saves sent at once (e.g. autosave and Update)
        # must not both pass the check and both write the next revision; the second gets a conflict instead.
        item = Article.objects.select_for_update().get(pk=item.pk)
        if expected_revision != item.revision:
            raise RevisionConflict
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
    check_slug(Article, profile, item.slug, item=item)
    if public_article(item):
        effective_cover = cover_asset if cover_present else item.cover_id
        if effective_cover:
            resolve_asset(effective_cover, public_required=True)
        category = item.category
        if not category or not public_article(category):
            raise ValidationError('A published article requires a published category.')
        tag_items = tags if tags is not None else (item.tags.all() if item.pk else [])
        for tag in tag_items:
            if not public_article(tag):
                raise ValidationError('A published article requires published tags.')
    item.body, media_specs = canonicalize_body_media(item.body)
    clean_instance(item)
    item.save()

    if tags is not None:
        item.tags.set(tags)
    if references is not None:
        sync_references(item, references)
    if cover_present:
        set_article_cover(item, cover_asset, public_required=public_article(item))
    sync_body_media(item, media_specs)
    event = event or ('created' if created else 'updated')
    audit(actor, item, event)
    snapshot(item, actor, event)
    return item


@transaction.atomic
def archive_article(*, article, actor, expected_revision):
    require_editor(actor)
    article = Article.objects.select_for_update().get(pk=article.pk)
    if expected_revision != article.revision:
        raise RevisionConflict
    article.status = 'archived'
    article.revision += 1
    article.save(update_fields=['status', 'revision', 'updated_at'])
    audit(actor, article, 'archived')
    snapshot(article, actor, 'archived')
    return article


def preview_draft(*, actor, values):
    """Validate and render an unsaved article without persisting anything."""
    require_editor(actor)
    values = dict(values)
    body, _specs = canonicalize_body_media(values.get('body') or empty_document())
    try:
        derived = render_tiptap(body, schema_version=values.get('body_schema_version', TIPTAP_SCHEMA_VERSION))
    except ValidationError as exc:
        raise ValidationError(exc.messages[0] if exc.messages else 'Invalid article body.') from None
    references = []
    for index, entry in enumerate(values.get('references') or [], 1):
        entry = _entry_values(entry, {'label', 'url', 'kind', 'note', 'is_public', 'position'}, f'Reference {index}')
        if not entry.get('is_public'):
            continue
        url = safe_url(entry.get('url'), required=True)
        references.append({'label': entry.get('label', ''), 'url': url, 'kind': entry.get('kind', 'other'),
                           'note': entry.get('note', ''), 'position': entry.get('position', index)})
    return {'title': values.get('title', ''), 'subtitle': values.get('subtitle', ''),
            'excerpt': values.get('excerpt', ''), **derived, 'references': references,
            'status': values.get('status', 'draft'),
            'publish_at': values.get('publish_at')}


def save_draft(*, profile, actor, values, item=None, expected_revision=None):
    values = dict(values)
    values.update({'status': 'draft', 'publish_at': None})
    return save_article(profile=profile, actor=actor, values=values, item=item,
                        expected_revision=expected_revision, event='draft-saved')


def publish_article(*, profile, actor, values, item, expected_revision, publish_at=None):
    values = dict(values)
    values.update({'status': 'published', 'publish_at': publish_at or timezone.now()})
    return save_article(profile=profile, actor=actor, values=values, item=item,
                        expected_revision=expected_revision, event='published')


def autosave_article(*, profile, actor, values, item, expected_revision):
    values = dict(values)
    for field in ('status', 'publish_at'):
        values.pop(field, None)
    return save_article(profile=profile, actor=actor, values=values, item=item,
                        expected_revision=expected_revision, event='autosaved')


@transaction.atomic
def restore_revision(*, article, revision_id, actor, expected_revision):
    require_editor(actor)
    if expected_revision != article.revision:
        raise RevisionConflict
    try:
        revision_id = int(revision_id)
    except (TypeError, ValueError):
        raise ValidationError('Choose a valid revision.') from None
    revision = ArticleRevision.objects.filter(article=article, pk=revision_id).first()
    if not revision:
        raise ValidationError('The selected revision is unavailable.')
    category = Category.objects.filter(profile=article.profile, slug=revision.category_slug).first()
    if not category:
        raise ValidationError('The archived category is unavailable.')
    wanted_slugs = list(revision.tag_slugs or [])
    tags = list(Tag.objects.filter(profile=article.profile, slug__in=wanted_slugs))
    if len(tags) != len(set(wanted_slugs)):
        raise ValidationError('An archived tag is unavailable.')
    values = {
        'title': revision.title, 'subtitle': revision.subtitle, 'excerpt': revision.excerpt,
        'slug': revision.slug, 'category': category, 'tags': tags, 'body': revision.body,
        'body_schema_version': revision.body_schema_version, 'cover_asset_id': revision.cover_id,
        'meta_title': revision.meta_title, 'meta_description': revision.meta_description,
        'canonical_url': revision.canonical_url, 'noindex': revision.noindex, 'featured': revision.featured,
        'featured_order': revision.featured_order,
    }
    return save_article(profile=article.profile, actor=actor, values=values, item=article,
                        expected_revision=expected_revision, event='restored')


def article_revisions(article):
    return [{'id': revision.pk, 'revision': revision.revision, 'event': revision.event,
             'created_at': revision.created_at, 'title': revision.title, 'slug': revision.slug,
             'actor': revision.actor.get_full_name().strip() or revision.actor.username}
            for revision in article.revisions.select_related('actor').order_by('-revision')]


@transaction.atomic
def save_taxonomy(*, model, profile, actor, values, item=None, expected_revision=None):
    require_editor(actor)
    values = dict(values)
    if 'profile' in values and values['profile'] != profile:
        raise ValidationError('Profile cannot be changed.')
    values.pop('profile', None)
    values.pop('revision', None)
    values.pop('created_at', None)
    values.pop('updated_at', None)
    if not set(values).issubset(TAXONOMY_FIELDS):
        raise ValidationError('Unsupported taxonomy fields were supplied.')
    created = item is None
    if created:
        item = model(owner=actor, profile=profile, **values)
    else:
        if expected_revision != item.revision:
            raise RevisionConflict
        for key, value in values.items():
            setattr(item, key, value)
        item.revision += 1
    check_slug(model, profile, item.slug, item=item)
    clean_instance(item)
    item.save()
    audit(actor, item, 'created' if created else 'updated')
    return item


@transaction.atomic
def archive_taxonomy(*, model, item, actor, expected_revision):
    require_editor(actor)
    if expected_revision != item.revision:
        raise RevisionConflict
    item.status = 'archived'
    item.revision += 1
    item.save(update_fields=['status', 'revision', 'updated_at'])
    audit(actor, item, 'archived')
    return item


def visible_categories(articles):
    return Category.public.filter(articles__in=articles).distinct().order_by('position', 'id')


def visible_tags(articles):
    return Tag.public.filter(articles__in=articles).distinct().order_by('position', 'id')


def validate_profile(profile_id):
    if not str(profile_id).isdigit() or len(str(profile_id)) > 10:
        raise ValidationError('A valid profile is required.')
    profile = SiteProfile.objects.filter(pk=profile_id).first()
    if not profile:
        raise ValidationError('A valid profile is required.')
    return profile


def public_author_name(article):
    """The byline visitors see. The profile owner is shown by the profile's display name (not the sign-in username);
    any other author falls back to their full name, then username. Callers should select_related('profile', 'author')."""
    profile = article.profile
    if article.author_id == profile.owner_id and profile.display_name.strip():
        return profile.display_name.strip()
    return article.author.get_full_name().strip() or article.author.username
