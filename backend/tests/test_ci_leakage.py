"""Phase 29 cross-model public-leakage regression matrix.

Every core model that exposes a ``public`` manager is exercised with a hidden
sentinel and a visible sentinel. Hidden rows must stay out of the public manager
regardless of whether privacy is modeled on the row itself (draft/unapproved)
or on its parent (project/article).
"""
import json
from datetime import date, timedelta
from itertools import count
from decimal import Decimal
from io import StringIO

from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import models
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from core.urls import public_patterns

PUBLIC_MARKER = 'phase29-public-fixture'
PRIVATE_MARKER = 'phase29-private-only'

HIDDEN_VALUES = {
    'status': 'draft',
    'approved': False,
    'publish_at': lambda: timezone.now() + timedelta(days=30),
    'is_private': True,
    'is_confidential': True,
    'consent': False,
    'claim_approved': False,
    'is_public': False,
    'show_social_links': False,
    'verification_status': 'unverified',
    'visibility': 'private',
    'upload_status': 'pending',
    'resource_type': 'document',
}
VISIBLE_VALUES = {
    'status': 'published',
    'approved': True,
    'publish_at': lambda: timezone.now() - timedelta(days=1),
    'is_private': False,
    'is_confidential': False,
    'consent': True,
    'claim_approved': True,
    'is_public': True,
    'show_social_links': True,
    'verification_status': 'verified',
    'visibility': 'public',
    'upload_status': 'ready',
    'resource_type': 'image',
}
PARENT_FIELDS = ('project', 'article')


_FIXTURE_SEQUENCE = count(1)


def token(model, field, max_length=None):
    value = f'{PUBLIC_MARKER}-{model.__name__.lower()}-{field}-{next(_FIXTURE_SEQUENCE):08x}'
    return value[-max_length:] if max_length else value


def build(model, hidden=False, depth=0, **overrides):
    """Create a fully populated row with safe generic values.

    Related publication rows are always visible unless a parent override is
    supplied; this isolates the visibility decision under test to the row or
    to the explicitly hidden parent.
    """
    if depth > 5:
        raise RuntimeError(f'fixture recursion limit while building {model.__name__}')
    values = {}
    for field in model._meta.concrete_fields:
        if field.primary_key or field.auto_created:
            continue
        if field.name in overrides:
            values[field.name] = overrides[field.name]
            continue
        if not field.is_relation:
            visibility_values = HIDDEN_VALUES if hidden else VISIBLE_VALUES
            if field.name in visibility_values:
                value = visibility_values[field.name]
                values[field.name] = value() if callable(value) else value
            elif field.has_default() or field.blank or field.null:
                continue
            elif isinstance(field, models.BooleanField):
                values[field.name] = True
            elif isinstance(field, models.DateTimeField):
                values[field.name] = timezone.now()
            elif isinstance(field, models.DateField):
                values[field.name] = date.today()
            elif isinstance(field, models.DecimalField):
                values[field.name] = Decimal('1.00')
            elif isinstance(field, (models.IntegerField, models.FloatField)):
                values[field.name] = 1
            elif isinstance(field, models.JSONField):
                values[field.name] = {}
            elif isinstance(field, models.URLField):
                value = f'https://example.test/{token(model, field.name, field.max_length)}'
                values[field.name] = value[:field.max_length] if field.max_length else value
            elif isinstance(field, models.EmailField):
                value = f'{token(model, field.name, field.max_length)}@example.test'
                values[field.name] = value[:field.max_length] if field.max_length else value
            else:
                values[field.name] = token(model, field.name, field.max_length)
            continue
        related = field.related_model
        if related is None or field.name in overrides:
            continue
        if not field.null and not field.has_default():
            related_hidden = hidden and field.name in PARENT_FIELDS
            values[field.name] = build(related, hidden=related_hidden, depth=depth + 1)
    return model.objects.create(**values)


def public_models():
    return [model for model in apps.get_models()
            if model._meta.app_label == 'core' and hasattr(model, 'public')]


@override_settings(ALLOWED_HOSTS=['testserver'])
class PublicManagerLeakageTests(TestCase):
    def test_hidden_and_visible_rows_across_every_public_manager(self):
        models = public_models()
        self.assertGreaterEqual(len(models), 31)
        for model in models:
            with self.subTest(model=model.__name__):
                hidden = build(model, hidden=True)
                visible = build(model, hidden=False)
                if model.__name__ == 'SocialLink':
                    from core.models import SiteSettings
                    settings_fields = {field.name for field in SiteSettings._meta.concrete_fields}
                    defaults = {
                        key: value() if callable(value) else value
                        for key, value in VISIBLE_VALUES.items() if key in settings_fields
                    }
                    SiteSettings.objects.get_or_create(
                        profile=visible.profile,
                        defaults=dict(owner=visible.owner, **defaults),
                    )
                    hidden_settings, _created = SiteSettings.objects.get_or_create(
                        profile=hidden.profile,
                        defaults=dict(owner=hidden.owner, **defaults),
                    )
                    hidden_settings.status = 'draft'
                    hidden_settings.approved = False
                    hidden_settings.save(update_fields=['status', 'approved'])
                public_ids = set(model.public.values_list('pk', flat=True))
                self.assertNotIn(hidden.pk, public_ids)
                self.assertIn(visible.pk, public_ids)


@override_settings(ALLOWED_HOSTS=['testserver'])
class PublicEndpointSentinelTests(TestCase):
    def test_hidden_sentinels_do_not_appear_on_any_public_endpoint(self):
        from core.models import Article, ContactMessage, MediaAsset, NewsletterSubscriber, SiteProfile

        owner = get_user_model().objects.create_superuser(
            username='leakage-owner', password='fixture-passphrase')
        profile = build(SiteProfile, hidden=False, owner=owner)
        hidden_profile = build(SiteProfile, hidden=True, owner=owner)
        build(Article, hidden=False, owner=owner, profile=profile)
        hidden_article = build(Article, hidden=True, owner=owner, profile=profile)
        build(MediaAsset, hidden=False, owner=owner)
        hidden_media = build(MediaAsset, hidden=True, owner=owner)
        hidden_profile.slug = f'{PRIVATE_MARKER}-profile'
        hidden_profile.display_name = PRIVATE_MARKER
        hidden_profile.save(update_fields=['slug', 'display_name'])
        hidden_article.slug = f'{PRIVATE_MARKER}-article'
        hidden_article.title = PRIVATE_MARKER
        hidden_article.save(update_fields=['slug', 'title'])
        hidden_media.public_id = f'{PRIVATE_MARKER}-media'
        hidden_media.alt = PRIVATE_MARKER
        hidden_media.save(update_fields=['public_id', 'alt'])
        ContactMessage.objects.create(
            name=PRIVATE_MARKER, email=f'{PRIVATE_MARKER}@example.test',
            subject=PRIVATE_MARKER, message=PRIVATE_MARKER, consent=True,
        )
        NewsletterSubscriber.objects.create(
            email=f'{PRIVATE_MARKER}@example.test', privacy_policy_version='2026-01')
        markers = [PRIVATE_MARKER]

        patterns, _namespace = public_patterns
        endpoints = []
        for pattern in patterns:
            view = getattr(pattern.callback, 'cls', None)
            if view is None or 'get' not in view.__dict__:
                continue
            kwargs = {}
            for name, converter in pattern.pattern.converters.items():
                if name == 'slug':
                    hidden_detail = pattern.name in ('writing-article', 'articles-detail')
                    kwargs[name] = hidden_article.slug if hidden_detail else profile.slug
                else:
                    kwargs[name] = 'fixture'
            endpoints.append(reverse(f'public:{pattern.name}', kwargs=kwargs))
        self.assertGreaterEqual(len(endpoints), 24)
        for path in endpoints:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertIn(response.status_code, (200, 404))
                body = response.content.decode('utf-8', errors='replace')
                for marker in markers:
                    self.assertNotIn(marker, body)

    def test_public_schema_excludes_private_model_components(self):
        output = StringIO()
        call_command('spectacular', '--validate', '--format', 'openapi-json',
                     stdout=output, stderr=StringIO())
        schema = json.loads(output.getvalue())
        components = json.dumps(schema.get('components', {}))
        for private in ('AdminSession', 'AdminTwoFactor', 'AdminRecoveryCode',
                        'ContactMessage', 'NewsletterSubscriber', 'NewsletterToken',
                        'PublicationInvalidationEvent', 'ContentAudit', 'AdminAuditEvent'):
            with self.subTest(private=private):
                self.assertNotIn(private, components)
