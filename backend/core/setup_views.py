"""Phase R11 part 3: the first-run setup wizard (``/admin/setup``).

A new owner deploys the app, sets ``SETUP_TOKEN`` in the backend environment and opens ``/admin/setup``. The wizard
creates the owner account and the first profile in one step, so nobody needs ``manage.py createsuperuser``.

- ``GET  /api/v1/admin/setup/status``: ``{"state": "open" | "closed" | "unconfigured"}``. Reveals nothing else.
- ``POST /api/v1/admin/setup/check``: with the token, the system check (✓/✗ only, never a secret) and the choices.
- ``POST /api/v1/admin/setup/complete``: with the token, creates the owner account and the primary profile.

Safety:
- every endpoint is internal (only the frontend server, which holds ``INTERNAL_AUTH_SECRET``, can call it);
- setup is open only on a fresh database: no superuser and no profile. Once the owner exists it is closed for good,
  whatever the token says;
- the token must be at least 32 characters; it is compared in constant time (digests, so length is not leaked);
- requests are rate-limited per client, and failures are logged without the token;
- ``complete`` takes a PostgreSQL advisory lock and checks the state again inside the transaction, so two browsers
  cannot both claim the site.
"""
import hashlib
import hmac
import logging
import re

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import connection, transaction
from django.utils.text import slugify
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle

from . import home_layout, theme as theme_engine
from .auth_views import InternalView
from .content_services import create_profile
from .features import FEATURES
from .models import HomeLayout, SiteFeatures, SiteProfile, SiteSettings, SiteTheme, SiteThemeVersion, SocialLink
from .social_platforms import PLATFORMS, url_error

audit = logging.getLogger('core.auth')

MIN_TOKEN_LENGTH = 32
SETUP_LOCK = 0x5E7_0B11  # an arbitrary constant: the advisory lock for "first owner"
NO_STORE = {'Cache-Control': 'private, no-store'}

# What the site is for (step 4). Each purpose switches on optional sections; the first matching home preset wins.
PURPOSES = {
    'hired': {'name': 'Get hired', 'features': ('awards', 'languages'), 'home': 'portfolio'},
    'clients': {'name': 'Win clients', 'features': ('testimonials', 'service_pricing', 'faq'), 'home': 'consultant'},
    'teach': {'name': 'Teach', 'features': (), 'home': 'educator'},
    'write': {'name': 'Write', 'features': ('library',), 'home': 'original'},
    'speak': {'name': 'Speak', 'features': ('speaking_page',), 'home': 'original'},
    'photography': {'name': 'Share photography', 'features': (), 'home': 'educator'},
}
HOME_PRIORITY = ('clients', 'hired', 'teach', 'photography', 'write', 'speak')
assert all(feature in FEATURES for spec in PURPOSES.values() for feature in spec['features'])
assert all(spec['home'] in home_layout.PRESETS for spec in PURPOSES.values())


class SetupThrottle(SimpleRateThrottle):
    scope = 'admin_setup'
    rate = '10/min'

    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


def setup_state():
    """``closed`` once an owner or any profile exists; ``unconfigured`` without a usable token; else ``open``."""
    if get_user_model().objects.filter(is_superuser=True).exists() or SiteProfile.objects.exists():
        return 'closed'
    if len(getattr(settings, 'SETUP_TOKEN', '') or '') < MIN_TOKEN_LENGTH:
        return 'unconfigured'
    return 'open'


def token_matches(supplied):
    expected = getattr(settings, 'SETUP_TOKEN', '') or ''
    if len(expected) < MIN_TOKEN_LENGTH or not isinstance(supplied, str):
        return False
    digest = lambda value: hashlib.sha256(value.encode('utf-8')).digest()  # noqa: E731
    return hmac.compare_digest(digest(expected), digest(supplied))


def system_checks():
    """✓/✗ for each service. Booleans only: no secret, key or address is ever returned."""
    cloudinary = bool(settings.CLOUDINARY_CLOUD_NAME and settings.CLOUDINARY_API_KEY and settings.CLOUDINARY_API_SECRET)
    email = bool(getattr(settings, 'RESEND_API_KEY', '') and getattr(settings, 'DEFAULT_FROM_EMAIL', ''))
    return [
        {'key': 'database', 'label': 'Database', 'ok': True, 'required': True,
         'detail': 'Connected.'},
        {'key': 'sign_in', 'label': 'Sign-in keys', 'ok': bool(settings.JWT_SIGNING_KEY and settings.INTERNAL_AUTH_SECRET),
         'required': True, 'detail': 'JWT_SIGNING_KEY and INTERNAL_AUTH_SECRET are set.'},
        {'key': 'media', 'label': 'Image storage (Cloudinary)', 'ok': cloudinary, 'required': False,
         'detail': 'Ready for uploads.' if cloudinary else
         'Not set up: you can finish setup, but you cannot upload images until CLOUDINARY_CLOUD_NAME, '
         'CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are set.'},
        {'key': 'email', 'label': 'Email (Resend)', 'ok': email, 'required': False,
         'detail': 'Ready to email you new messages.' if email else
         'Not set up: messages are still saved in your Studio inbox, but you will not get an email until '
         'RESEND_API_KEY and DEFAULT_FROM_EMAIL are set.'},
        {'key': 'site_url', 'label': 'Site address', 'ok': bool(getattr(settings, 'PUBLIC_SITE_URL', '')),
         'required': False,
         'detail': 'Set.' if getattr(settings, 'PUBLIC_SITE_URL', '') else
         'PUBLIC_SITE_URL is not set on the backend. Links in emails will not point to your site until it is.'},
    ]


def choices():
    return {
        'purposes': [{'key': key, 'name': spec['name']} for key, spec in PURPOSES.items()],
        'themes': [{'key': key, 'name': preset['name'], 'description': preset['description'],
                    'colours': {name: preset['base'][name] for name in ('primary', 'accent', 'highlight', 'background', 'text')}}
                   for key, preset in theme_engine.PRESETS.items()],
        'platforms': [{'key': key, 'name': value[0]} for key, value in PLATFORMS.items()],
    }


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=256, trim_whitespace=True)


class SocialEntrySerializer(serializers.Serializer):
    platform = serializers.ChoiceField(choices=list(PLATFORMS))
    url = serializers.URLField(max_length=500)

    def validate(self, attrs):
        if not re.match(r'^https?://', attrs['url'], re.IGNORECASE):
            raise serializers.ValidationError({'url': 'Enter a web address starting with https://.'})
        message = url_error(attrs['platform'], attrs['url'])
        if message:
            raise serializers.ValidationError({'url': message})
        return attrs


class CompleteSerializer(TokenSerializer):
    username = serializers.CharField(max_length=150, trim_whitespace=True)
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(max_length=1024, trim_whitespace=False, write_only=True)
    display_name = serializers.CharField(max_length=150, trim_whitespace=True)
    headline = serializers.CharField(max_length=250, required=False, allow_blank=True, default='')
    bio = serializers.CharField(max_length=2000, required=False, allow_blank=True, default='')
    location = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    purposes = serializers.ListField(child=serializers.ChoiceField(choices=list(PURPOSES)), required=False,
                                     default=list, max_length=len(PURPOSES))
    theme = serializers.ChoiceField(choices=list(theme_engine.PRESETS), required=False, default=theme_engine.DEFAULT_PRESET)
    contact_email = serializers.EmailField(max_length=254, required=False, allow_blank=True, default='')
    show_contact_email = serializers.BooleanField(required=False, default=False)
    whatsapp_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default='')
    social = SocialEntrySerializer(many=True, required=False, default=list, max_length=8)
    go_live = serializers.BooleanField(required=False, default=False)

    def validate_username(self, value):
        try:
            get_user_model().username_validator(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError('Use letters, numbers and @ . + - _ only.') from exc
        if get_user_model().objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('That username is taken. Choose another.')
        return value

    def validate_display_name(self, value):
        if not slugify(value):
            raise serializers.ValidationError('Use at least one letter or number.')
        return value

    def validate_whatsapp_number(self, value):
        value = re.sub(r'[\s()-]', '', value or '')
        if value and not re.fullmatch(r'\+?\d{8,15}', value):
            raise serializers.ValidationError('Enter a valid WhatsApp number, for example +2348012345678.')
        return value

    def validate(self, attrs):
        if attrs['show_contact_email'] and not attrs['contact_email']:
            raise serializers.ValidationError({'contact_email': 'Enter the email address to show.'})
        return attrs

    def validate_password(self, value):
        # Field level, so the rules show together with any other mistake. The username and email feed the
        # "too similar" rule; they are read raw because their own validation may not have run yet.
        initial = self.initial_data if isinstance(self.initial_data, dict) else {}
        candidate = get_user_model()(username=str(initial.get('username', ''))[:150], email=str(initial.get('email', ''))[:254])
        try:
            validate_password(value, candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return value


def _messages(detail):
    """Every message in a nested DRF error detail (lists, dicts keyed by field or by list position)."""
    if isinstance(detail, dict):
        return [message for value in detail.values() for message in _messages(value)]
    if isinstance(detail, (list, tuple)):
        return [message for value in detail for message in _messages(value)]
    return [str(detail)]


def field_messages(errors):
    """``{field: [message, ...]}`` with nested social-link errors flattened to "Link 2: ..."."""
    fields = {}
    for field, detail in errors.items():
        name = 'form' if field == 'non_field_errors' else field
        if field == 'social' and isinstance(detail, (dict, list)):
            entries = detail.items() if isinstance(detail, dict) else enumerate(detail)
            nested = [(int(index), item) for index, item in entries if isinstance(item, dict) and item]
            if nested:
                fields[name] = [f'Link {index + 1}: {message}' for index, item in nested for message in _messages(item)][:5]
                continue
        fields[name] = _messages(detail)[:5]
    return fields


def _closed():
    return Response({'error': 'Setup is closed. Sign in instead.', 'state': 'closed'}, status=403, headers=NO_STORE)


def _authorise(request):
    """The token gate shared by ``check`` and ``complete``. Returns an error response or ``None``."""
    state = setup_state()
    if state == 'closed':
        return _closed()
    if state == 'unconfigured':
        return Response({'error': 'Setup is not switched on. Set SETUP_TOKEN on the backend first.',
                         'state': 'unconfigured'}, status=403, headers=NO_STORE)
    if not token_matches(request.data.get('token') if isinstance(request.data, dict) else None):
        audit.warning('admin_setup_token_rejected')
        return Response({'error': 'That setup token is not right. Copy it again from your backend settings.'},
                        status=403, headers=NO_STORE)
    return None


def _home_preset(purposes):
    for key in HOME_PRIORITY:
        if key in purposes:
            return PURPOSES[key]['home']
    return 'original'


def _unique_slug(model, base):
    slug, n = base, 2
    while model.objects.filter(slug=slug).exists():
        suffix = f'-{n}'
        slug, n = f'{base[:120 - len(suffix)]}{suffix}', n + 1
    return slug


def build_site(user, data):
    """Create the primary profile and its starting settings. Called inside the setup transaction."""
    from .theme_views import theme_values
    status = 'published' if data['go_live'] else 'draft'
    profile = create_profile(actor=user, slug=_unique_slug(SiteProfile, slugify(data['display_name'])[:60]),
                             display_name=data['display_name'], headline=data['headline'], bio=data['bio'], status=status)
    profile.is_primary = True
    profile.save(update_fields=['is_primary'])
    site_settings = SiteSettings.objects.get(profile=profile)
    for field, value in {'status': 'published', 'contact_email': data['contact_email'],
                         'show_contact_email': data['show_contact_email'], 'whatsapp_number': data['whatsapp_number'],
                         'show_whatsapp': bool(data['whatsapp_number']), 'location': data['location'],
                         'show_location': bool(data['location'])}.items():
        setattr(site_settings, field, value)
    site_settings.save()
    preset = theme_engine.PRESETS[data['theme']]
    theme = SiteTheme.objects.create(profile=profile, preset=data['theme'], **preset['base'], **preset['fonts'],
                                     revision=1, updated_by=user)
    SiteThemeVersion.objects.create(theme=theme, revision=1, snapshot=theme_values(theme), actor=user)
    HomeLayout.objects.create(profile=profile, sections=home_layout.preset_sections(_home_preset(data['purposes'])),
                              revision=1, updated_by=user)
    switched = {feature for key in data['purposes'] for feature in PURPOSES[key]['features']}
    SiteFeatures.objects.create(profile=profile, **{feature: feature in switched for feature in FEATURES})
    for position, entry in enumerate(data['social']):
        SocialLink.objects.create(profile=profile, owner=user, status='published', platform=entry['platform'],
                                  url=entry['url'], position=position, is_primary=position == 0,
                                  slug=_unique_slug(SocialLink, f'{profile.slug[:100]}-{entry["platform"]}'[:120]))
    return profile


@extend_schema(exclude=True)
class SetupStatusView(InternalView):
    throttle_classes = [SetupThrottle]

    def get(self, request):
        return Response({'state': setup_state()}, headers=NO_STORE)


@extend_schema(exclude=True)
class SetupCheckView(InternalView):
    throttle_classes = [SetupThrottle]

    def post(self, request):
        denied = _authorise(request)
        if denied:
            return denied
        return Response({'checks': system_checks(), **choices()}, headers=NO_STORE)


@extend_schema(exclude=True)
class SetupCompleteView(InternalView):
    throttle_classes = [SetupThrottle]

    def post(self, request):
        denied = _authorise(request)
        if denied:
            return denied
        serializer = CompleteSerializer(data=request.data)
        if not serializer.is_valid():
            # The wizard's own messages (and Django's password rules) are shown as they are, bypassing the generic
            # masking in core.validation: they are fixed strings and never echo the submitted values.
            return Response({'error': 'Please correct the highlighted fields.', 'fields': field_messages(serializer.errors)},
                            status=400, headers=NO_STORE)
        data = serializer.validated_data
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute('SELECT pg_advisory_xact_lock(%s)', [SETUP_LOCK])
            if setup_state() != 'open':
                return _closed()
            user = get_user_model()(username=data['username'], email=data['email'], is_staff=True, is_superuser=True)
            user.set_password(data['password'])
            user.save()
            profile = build_site(user, data)
        audit.warning('admin_setup_completed user_id=%s profile_id=%s', user.pk, profile.pk)
        return Response({'username': user.username, 'profile': {'slug': profile.slug, 'status': profile.status}},
                        status=201, headers=NO_STORE)
