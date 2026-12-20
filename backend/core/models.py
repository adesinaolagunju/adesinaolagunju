import calendar
import uuid
from datetime import date
from urllib.parse import urlsplit

from django.conf import settings
from django.db import models, router, transaction
from django.core.exceptions import ValidationError
from django.core.validators import URLValidator
from django.utils import timezone

from .rich_text import TIPTAP_SCHEMA_VERSION, empty_document, render_tiptap
from .social_platforms import CHOICES as SOCIAL_PLATFORM_CHOICES


DATE_PRECISION_CHOICES = [('year', 'Year'), ('month', 'Month'), ('day', 'Day')]
VERIFICATION_CHOICES = [('unverified', 'Unverified'), ('verified', 'Verified')]


def validate_partial_date(precision, year, month, day, label):
    """Validate a partially known date without inventing missing components."""
    if precision not in ('', 'year', 'month', 'day'):
        raise ValidationError(f'{label} precision is invalid.')
    if not precision:
        if any(value is not None for value in (year, month, day)):
            raise ValidationError(f'{label} date components require a precision.')
        return
    if year is None or not 1 <= year <= 9999:
        raise ValidationError(f'{label} requires a valid year.')
    if precision == 'year':
        if month is not None or day is not None:
            raise ValidationError(f'{label} year precision cannot include a month or day.')
        return
    if month is None or not 1 <= month <= 12:
        raise ValidationError(f'{label} requires a valid month.')
    if precision == 'month':
        if day is not None:
            raise ValidationError(f'{label} month precision cannot include a day.')
        return
    if day is None:
        raise ValidationError(f'{label} requires a valid day.')
    try:
        date(year, month, day)
    except ValueError:
        raise ValidationError(f'{label} is not a valid calendar date.') from None


def partial_date_bounds(precision, year, month, day, *, end=False):
    """Return comparable bounds for a partially known date, or None when absent."""
    if not precision or year is None:
        return None
    if precision == 'year':
        return date(year, 12, 31) if end else date(year, 1, 1)
    if precision == 'month':
        last = calendar.monthrange(year, month)[1]
        return date(year, month, last) if end else date(year, month, 1)
    return date(year, month, day)


def validate_lines(value, label, *, max_items=20, max_length=500):
    if not isinstance(value, list) or len(value) > max_items:
        raise ValidationError(f'{label} must be a list of at most {max_items} short entries.')
    if any(not isinstance(item, str) or len(item) > max_length for item in value):
        raise ValidationError(f'{label} entries must be text of at most {max_length} characters.')


def validate_http_url(value, label):
    """Validate an external URL without allowing embedded credentials or scripts."""
    if not value:
        return ''
    try:
        parsed = urlsplit(value)
    except ValueError:
        raise ValidationError(f'{label} is invalid.') from None
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
        raise ValidationError(f'{label} must be an HTTP(S) URL without credentials.')
    return value


class CareerDates(models.Model):
    start_precision = models.CharField(max_length=5, choices=DATE_PRECISION_CHOICES, blank=True)
    start_year = models.PositiveSmallIntegerField(null=True, blank=True)
    start_month = models.PositiveSmallIntegerField(null=True, blank=True)
    start_day = models.PositiveSmallIntegerField(null=True, blank=True)
    end_precision = models.CharField(max_length=5, choices=DATE_PRECISION_CHOICES, blank=True)
    end_year = models.PositiveSmallIntegerField(null=True, blank=True)
    end_month = models.PositiveSmallIntegerField(null=True, blank=True)
    end_day = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        abstract = True

    def clean_career_dates(self, *, start_required=True, current=False):
        validate_partial_date(self.start_precision, self.start_year, self.start_month, self.start_day, 'Start')
        validate_partial_date(self.end_precision, self.end_year, self.end_month, self.end_day, 'End')
        if start_required and not self.start_precision:
            raise ValidationError('A start date with a known precision is required.')
        if current:
            if self.end_precision or any(value is not None for value in (self.end_year, self.end_month, self.end_day)):
                raise ValidationError('A current role cannot have an end date.')
            return
        start = partial_date_bounds(self.start_precision, self.start_year, self.start_month, self.start_day)
        end = partial_date_bounds(self.end_precision, self.end_year, self.end_month, self.end_day, end=True)
        if start and end and start > end:
            raise ValidationError('The end date cannot precede the start date.')


class AdminSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='admin_sessions')
    refresh_id = models.UUIDField(default=uuid.uuid4)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'revoked_at', 'expires_at'], name='admin_session_user_idx')]


class AdminTwoFactor(models.Model):
    """Optional TOTP enrollment. The secret is encrypted; no code is stored."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='admin_two_factor')
    secret_ciphertext = models.TextField()
    enabled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    enabled_at = models.DateTimeField(null=True, blank=True)
    last_totp_step = models.BigIntegerField(null=True, blank=True)

    def __str__(self):
        return f'admin-two-factor:{self.user_id}'


class AdminRecoveryCode(models.Model):
    """One-time fallback codes stored only as salted password hashes."""

    two_factor = models.ForeignKey(AdminTwoFactor, on_delete=models.CASCADE, related_name='recovery_codes')
    code_hash = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['two_factor', 'used_at'], name='admin_recovery_user_idx')]


class Timestamped(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class PublicQuerySet(models.QuerySet):
    def visible(self):
        return self.filter(status='published', publish_at__lte=timezone.now())


class PublishedManager(models.Manager.from_queryset(PublicQuerySet)):
    def get_queryset(self):
        return super().get_queryset().visible()


class ChildPublishedManager(PublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(
            profile__status='published', profile__publish_at__lte=timezone.now(),
        )


class SocialPublishedManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(
            profile__status='published', profile__publish_at__lte=timezone.now(),
            profile__site_settings__show_social_links=True,
        )


class IdentityPublicManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(is_private=False)


class Publication(Timestamped):
    """Content lifecycle: draft, published or archived, with an optional publish time.

    A published item is public once ``publish_at`` is due (and its parent profile is live).
    Publishing without a time stamps ``publish_at`` with now, so published content is never
    silently hidden. A future ``publish_at`` means the item is scheduled.
    """
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        PUBLISHED = 'published', 'Published'
        ARCHIVED = 'archived', 'Archived'

    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    publish_at = models.DateTimeField(null=True, blank=True)
    revision = models.PositiveIntegerField(default=1)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    objects = PublicQuerySet.as_manager()
    public = PublishedManager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.status == self.Status.PUBLISHED and self.publish_at is None:
            self.publish_at = timezone.now()
            update_fields = kwargs.get('update_fields')
            if update_fields is not None and 'publish_at' not in update_fields:
                kwargs['update_fields'] = list(update_fields) + ['publish_at']
        super().save(*args, **kwargs)


class Slugged(models.Model):
    slug = models.SlugField(max_length=120, unique=True)

    class Meta:
        abstract = True


class SiteProfile(Publication, Slugged):
    display_name = models.CharField(max_length=150)
    headline = models.CharField(max_length=250, blank=True)
    bio = models.TextField(blank=True)
    # Phase 7a: home page copy. Verified facts only; the Studio hints say so. Line limits are enforced by the serializer.
    brand_statement = models.TextField(blank=True, max_length=600, help_text='One line per row, up to three rows.')
    highlights = models.TextField(blank=True, max_length=1200, help_text='One verified fact per line, up to five.')
    closing_invitation = models.CharField(max_length=200, blank=True)
    # Phase R11 part 2: the profile the public site shows (unless SITE_PROFILE_SLUG overrides it) and the Studio edits.
    is_primary = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['is_primary'], condition=models.Q(is_primary=True), name='one_primary_profile')]


class SiteSettings(Publication):
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='site_settings')
    show_social_links = models.BooleanField(default=True)
    show_resume = models.BooleanField(default=False)
    contact_email = models.EmailField(max_length=254, blank=True, default='')
    show_contact_email = models.BooleanField(default=False)
    whatsapp_number = models.CharField(max_length=20, blank=True, default='')
    show_whatsapp = models.BooleanField(default=False)
    location = models.CharField(max_length=200, blank=True, default='')
    show_location = models.BooleanField(default=False)
    # Phase R11 part 2: where new contact messages are emailed. Empty means CONTACT_RECEIVER_EMAIL from the environment.
    notification_email = models.EmailField(max_length=254, blank=True, default='')
    public = ChildPublishedManager()


class SiteTheme(Timestamped):
    """Brand colours and fonts for the public site (phase R1). No row means the "Original" preset.

    Values are validated by ``core.theme`` (format, allow-listed fonts, contrast in light and dark mode) before they
    are saved; the public tokens are derived from them on read.
    """
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='theme')
    preset = models.CharField(max_length=20, default='original')
    primary = models.CharField(max_length=7, default='#14213D')
    accent = models.CharField(max_length=7, default='#167D4B')
    highlight = models.CharField(max_length=7, default='#E5B45A')
    background = models.CharField(max_length=7, default='#FAFAF7')
    surface = models.CharField(max_length=7, default='#FFFFFF')
    text = models.CharField(max_length=7, default='#252A32')
    dark_overrides = models.JSONField(default=dict, blank=True)
    heading_font = models.CharField(max_length=20, default='montserrat')
    body_font = models.CharField(max_length=20, default='inter')
    reading_font = models.CharField(max_length=20, default='playfair')
    allow_dark_mode = models.BooleanField(default=True)
    revision = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')


class SiteThemeVersion(models.Model):
    """A published theme, kept so the owner can restore it (the newest 20 are kept)."""
    theme = models.ForeignKey(SiteTheme, on_delete=models.CASCADE, related_name='versions')
    revision = models.PositiveIntegerField()
    snapshot = models.JSONField()
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                              related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']


class SiteChrome(Timestamped):
    """Header, footer and menu settings (phase R4). No row means the launch layout (``core.chrome`` defaults)."""
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='chrome')
    navigation = models.JSONField(default=list, blank=True)
    header_cta_enabled = models.BooleanField(default=False)
    header_cta_label = models.CharField(max_length=40, default="Let's talk")
    header_cta_href = models.CharField(max_length=300, default='/contact')
    availability_status = models.CharField(max_length=12, default='hidden')
    availability_text = models.CharField(max_length=80, blank=True)
    footer_tagline = models.CharField(max_length=200, blank=True)
    footer_cta_enabled = models.BooleanField(default=False)
    footer_cta_title = models.CharField(max_length=120, default="Let's build something meaningful together.")
    footer_cta_label = models.CharField(max_length=40, default='Start a conversation')
    footer_cta_href = models.CharField(max_length=300, default='/contact')
    footer_note = models.CharField(max_length=120, blank=True)
    show_local_time = models.BooleanField(default=False)
    time_zone = models.CharField(max_length=64, default='Africa/Lagos')
    show_back_to_top = models.BooleanField(default=True)
    revision = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')


class HomeLayout(Timestamped):
    """Home page blocks: order, on/off, titles, counts (phase R5). No row means the launch page (``core.home_layout``)."""
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='home_layout')
    sections = models.JSONField(default=list, blank=True)
    revision = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')


class SiteText(Timestamped):
    """The owner's wording overrides for public labels and headings (phase R6). Keys: ``core.site_text.KEYS``."""
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='site_text')
    values = models.JSONField(default=dict, blank=True)
    revision = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')


class SitePage(Timestamped):
    """A simple rich-text page: Now, Uses or Press kit (phase R6). Hidden until ``enabled`` (the owner's switch)."""
    class Kind(models.TextChoices):
        NOW = 'now', 'Now'
        USES = 'uses', 'Uses'
        PRESS = 'press', 'Press kit'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='site_pages')
    kind = models.CharField(max_length=10, choices=Kind.choices)
    enabled = models.BooleanField(default=False)
    title = models.CharField(max_length=120)
    intro = models.CharField(max_length=300, blank=True)
    body = models.JSONField(default=empty_document, blank=True)
    safe_html = models.TextField(blank=True, editable=False)
    plain_text = models.TextField(blank=True, editable=False)
    meta_description = models.CharField(max_length=300, blank=True)
    revision = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'kind'], name='unique_site_page_kind')]


class SocialLink(Publication, Slugged):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='social_links')
    # Phase R2: the platform decides the icon. ``label`` is now an optional custom name (default: the platform name).
    platform = models.CharField(max_length=40, choices=SOCIAL_PLATFORM_CHOICES, default='website')
    handle = models.CharField(max_length=120, blank=True)
    label = models.CharField(max_length=80, blank=True)
    url = models.URLField(max_length=500, validators=[URLValidator(schemes=['http', 'https'])])
    position = models.PositiveIntegerField(default=0)
    show_in_footer = models.BooleanField(default=True)
    show_on_contact = models.BooleanField(default=True)
    show_in_hero = models.BooleanField(default=False)
    show_in_header = models.BooleanField(default=False)
    is_primary = models.BooleanField(default=False)
    public = SocialPublishedManager()

    def clean(self):
        from .social_platforms import url_error
        super().clean()
        if self.url:
            message = url_error(self.platform, self.url) if self.platform in dict(SOCIAL_PLATFORM_CHOICES) else None
            if message:
                raise ValidationError({'url': message})


class ProfileSlug(models.Model):
    slug = models.SlugField(max_length=120, unique=True)
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='slug_history')
    ever_published = models.BooleanField(default=False)


class ContentAudit(Timestamped):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    profile = models.ForeignKey(SiteProfile, on_delete=models.PROTECT, related_name='audit_events')
    event = models.CharField(max_length=32)
    revision = models.PositiveIntegerField()
    entity_type = models.CharField(max_length=32, default='profile')
    entity_id = models.PositiveBigIntegerField(default=0)


class MediaAsset(Timestamped):
    class Visibility(models.TextChoices):
        PRIVATE = 'private', 'Private'
        PUBLIC = 'public', 'Public'

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    public_id = models.CharField(max_length=200, unique=True)
    resource_type = models.CharField(max_length=20, default='image')
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    format = models.CharField(max_length=10)
    size = models.PositiveIntegerField()
    alt = models.CharField(max_length=250)
    caption = models.CharField(max_length=500, blank=True)
    credit = models.CharField(max_length=250, blank=True)
    visibility = models.CharField(max_length=10, choices=Visibility.choices, default=Visibility.PUBLIC)
    checksum = models.CharField(max_length=64)
    focal_x = models.FloatField(default=0.5)
    focal_y = models.FloatField(default=0.5)
    upload_status = models.CharField(max_length=10, choices=[('pending', 'Pending'), ('ready', 'Ready'), ('failed', 'Failed')], default='pending')
    revision = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['checksum', 'visibility'], name='unique_media_checksum_visibility'),
        ]


class MediaUsage(Timestamped):
    asset = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, related_name='usages')
    content_type = models.CharField(max_length=100)
    object_id = models.PositiveBigIntegerField()
    role = models.CharField(max_length=100)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['asset', 'content_type', 'object_id', 'role'], name='unique_media_usage'),
        ]


class IdentitySection(Publication):
    class Kind(models.TextChoices):
        CHAPTER = 'chapter', 'Biography chapter'
        ACKNOWLEDGEMENT = 'acknowledgement', 'Acknowledgement'
        VALUE = 'value', 'Value'
        MISSION = 'mission', 'Mission'
        VISION = 'vision', 'Vision'
        PHILOSOPHY = 'philosophy', 'Philosophy'
        MILESTONE = 'milestone', 'Timeline milestone'
        PILLAR = 'pillar', 'Identity pillar'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='identity_sections')
    kind = models.CharField(max_length=20, choices=Kind.choices)
    slug = models.SlugField(max_length=120)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)
    is_private = models.BooleanField(default=True)
    source_note = models.TextField(blank=True)
    date_precision = models.CharField(max_length=5, choices=[('year', 'Year'), ('month', 'Month'), ('day', 'Day')], blank=True)
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    month = models.PositiveSmallIntegerField(null=True, blank=True)
    day = models.PositiveSmallIntegerField(null=True, blank=True)
    public = IdentityPublicManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'kind', 'slug'], name='unique_identity_section_slug')]

    def clean(self):
        from datetime import date
        from django.core.exceptions import ValidationError

        super().clean()
        if self.kind != self.Kind.MILESTONE:
            if self.date_precision or any(value is not None for value in (self.year, self.month, self.day)):
                raise ValidationError('Dates are only supported for timeline milestones.')
            return
        if not self.date_precision:
            if any(value is not None for value in (self.year, self.month, self.day)):
                raise ValidationError('Date precision is required when a date is supplied.')
            return
        if self.year is None or not 1 <= self.year <= 9999:
            raise ValidationError('A valid year is required.')
        if self.date_precision == 'year' and (self.month is not None or self.day is not None):
            raise ValidationError('Year precision cannot include a month or day.')
        if self.date_precision in ('month', 'day') and (self.month is None or not 1 <= self.month <= 12):
            raise ValidationError('A valid month is required.')
        if self.date_precision == 'month' and self.day is not None:
            raise ValidationError('Month precision cannot include a day.')
        if self.date_precision == 'day':
            try:
                date(self.year, self.month, self.day)
            except (ValueError, TypeError):
                raise ValidationError('A valid calendar date is required.') from None


class CareerOrganization(Publication):
    """An employer, school or credential issuer owned by a profile."""

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='career_organizations')
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    website = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])
    description = models.TextField(blank=True)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_career_organization_slug')]

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('An organization name is required.')


class Education(Publication, CareerDates):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='education_entries')
    organization = models.ForeignKey(CareerOrganization, on_delete=models.PROTECT, null=True, blank=True,
                                     related_name='education_entries')
    organization_name = models.CharField(max_length=200, blank=True)
    slug = models.SlugField(max_length=120)
    degree = models.CharField(max_length=200)
    field_of_study = models.CharField(max_length=200, blank=True)
    location = models.CharField(max_length=200, blank=True)
    summary = models.TextField(blank=True)
    achievements = models.JSONField(default=list, blank=True)
    is_current = models.BooleanField(default=False)
    verified_url = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_education_slug')]

    def clean(self):
        super().clean()
        if not self.degree.strip():
            raise ValidationError('A qualification is required.')
        validate_lines(self.achievements, 'Achievements')
        self.clean_career_dates(current=self.is_current)


class Experience(Publication, CareerDates):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='experiences')
    organization = models.ForeignKey(CareerOrganization, on_delete=models.PROTECT, null=True, blank=True,
                                     related_name='experiences')
    organization_name = models.CharField(max_length=200, blank=True)
    slug = models.SlugField(max_length=120)
    role = models.CharField(max_length=200)
    employment_type = models.CharField(max_length=80, blank=True)
    location = models.CharField(max_length=200, blank=True)
    summary = models.TextField(blank=True)
    achievements = models.JSONField(default=list, blank=True)
    is_current = models.BooleanField(default=False)
    is_confidential = models.BooleanField(default=False)
    confidential_note = models.TextField(blank=True)
    verified_url = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])
    skills = models.ManyToManyField('Skill', blank=True, related_name='experiences')
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_experience_slug')]

    def clean(self):
        super().clean()
        if not self.role.strip():
            raise ValidationError('A role is required.')
        validate_lines(self.achievements, 'Achievements')
        self.clean_career_dates(current=self.is_current)


class SkillGroup(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='skill_groups')
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=120)
    description = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_skill_group_slug')]

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A group name is required.')


class Skill(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='skills')
    group = models.ForeignKey(SkillGroup, on_delete=models.PROTECT, related_name='skills')
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=120)
    description = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)
    is_featured = models.BooleanField(default=False)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_skill_slug')]

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A skill name is required.')
        if self.group_id and self.group.profile_id != self.profile_id:
            raise ValidationError('The skill group must belong to the same profile.')


class Credential(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='credentials')
    organization = models.ForeignKey(CareerOrganization, on_delete=models.PROTECT, null=True, blank=True,
                                     related_name='credentials')
    issuer_name = models.CharField(max_length=200, blank=True)
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    credential_id = models.CharField(max_length=200, blank=True)
    credential_type = models.CharField(max_length=80, blank=True)
    description = models.TextField(blank=True)
    achievements = models.JSONField(default=list, blank=True)
    verification_status = models.CharField(max_length=12, choices=VERIFICATION_CHOICES, default='unverified')
    verified_url = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])
    verified_at = models.DateTimeField(null=True, blank=True)
    issued_precision = models.CharField(max_length=5, choices=DATE_PRECISION_CHOICES)
    issued_year = models.PositiveSmallIntegerField(null=True, blank=True)
    issued_month = models.PositiveSmallIntegerField(null=True, blank=True)
    issued_day = models.PositiveSmallIntegerField(null=True, blank=True)
    expires_precision = models.CharField(max_length=5, choices=DATE_PRECISION_CHOICES, blank=True)
    expires_year = models.PositiveSmallIntegerField(null=True, blank=True)
    expires_month = models.PositiveSmallIntegerField(null=True, blank=True)
    expires_day = models.PositiveSmallIntegerField(null=True, blank=True)
    skills = models.ManyToManyField(Skill, blank=True, related_name='credentials')
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_credential_slug')]

    def clean(self):
        super().clean()
        if not self.title.strip():
            raise ValidationError('A credential title is required.')
        validate_lines(self.achievements, 'Evidence')
        validate_partial_date(self.issued_precision, self.issued_year, self.issued_month, self.issued_day, 'Issued')
        validate_partial_date(self.expires_precision, self.expires_year, self.expires_month, self.expires_day, 'Expires')
        if not self.issued_precision:
            raise ValidationError('An issue date with a known precision is required.')
        issued = partial_date_bounds(self.issued_precision, self.issued_year, self.issued_month, self.issued_day)
        expires = partial_date_bounds(self.expires_precision, self.expires_year, self.expires_month, self.expires_day, end=True)
        if issued and expires and issued > expires:
            raise ValidationError('The expiry date cannot precede the issue date.')
        if self.verification_status == 'verified' and self.verified_at is None:
            self.verified_at = timezone.now()
        if self.verification_status != 'verified':
            self.verified_at = None


# ---------------------------------------------------------------------------
# Phase 11 — portfolio engineering case studies
# ---------------------------------------------------------------------------

def visible_project_filter(prefix='project__'):
    """Parent visibility shared by all publicly renderable project children."""
    now = timezone.now()
    return {
        f'{prefix}status': 'published',
        f'{prefix}publish_at__lte': now,
        f'{prefix}is_confidential': False,
        f'{prefix}profile__status': 'published',
        f'{prefix}profile__publish_at__lte': now,
    }


class ProjectPublicManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(is_confidential=False)


class ProjectSectionPublicManager(PublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(**visible_project_filter())


class ProjectRelatedPublicManager(models.Manager):
    extra_filters = {}

    def get_queryset(self):
        return super().get_queryset().filter(**visible_project_filter(), **self.extra_filters)


class ProjectMetricPublicManager(ProjectRelatedPublicManager):
    extra_filters = {'claim_approved': True}


class ProjectLinkPublicManager(ProjectRelatedPublicManager):
    extra_filters = {'is_public': True}


class ProjectMediaPublicManager(ProjectRelatedPublicManager):
    extra_filters = {
        'is_confidential': False,
        'asset__visibility': MediaAsset.Visibility.PUBLIC,
        'asset__upload_status': 'ready',
        'asset__resource_type': 'image',
    }


class Project(Publication, CareerDates):
    class Classification(models.TextChoices):
        CREATIVE_WORK = 'creative_work', 'Other creative work'
        SOFTWARE = 'software', 'Software application'
        WEBSITE = 'website', 'Website'
        WEB_APP = 'web_app', 'Web application'
        MOBILE_APP = 'mobile_app', 'Mobile application'
        OPEN_SOURCE = 'open_source', 'Open-source project'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='projects')
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    # A case study's categories are skill groups (one or more), so the Work page and Experience share one list.
    categories = models.ManyToManyField('SkillGroup', blank=True, related_name='case_studies')
    classification = models.CharField(max_length=20, choices=Classification.choices, default=Classification.CREATIVE_WORK)
    class WorkType(models.TextChoices):
        INDEPENDENT = 'independent', 'Independent'
        TEAM = 'team', 'Team'
        CLIENT = 'client', 'Client'

    work_type = models.CharField(max_length=12, choices=WorkType.choices, default=WorkType.INDEPENDENT)
    meta_title = models.CharField(max_length=70, blank=True)
    meta_description = models.CharField(max_length=160, blank=True)
    application_category = models.CharField(max_length=120, blank=True)
    operating_system = models.CharField(max_length=120, blank=True)
    summary = models.TextField(blank=True)
    role = models.CharField(max_length=200)
    problem = models.TextField(blank=True)
    solution = models.TextField(blank=True)
    architecture = models.TextField(blank=True)
    outcomes = models.TextField(blank=True)
    lessons = models.TextField(blank=True)
    is_ongoing = models.BooleanField(default=False)
    is_confidential = models.BooleanField(default=False)
    private_note = models.TextField(blank=True)
    featured = models.BooleanField(default=False)
    featured_order = models.PositiveIntegerField(default=0)
    # The technologies a case study used. They are skills: one list for the whole site (no separate technology table).
    skills = models.ManyToManyField('Skill', blank=True, related_name='projects')
    objects = models.Manager()
    public = ProjectPublicManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_portfolio_project_slug')]

    def __str__(self):
        return self.title

    def clean(self):
        super().clean()
        if not self.title.strip():
            raise ValidationError('A project title is required.')
        # At least one category is required by the API (categories are a many-to-many link, set after saving).
        if not self.role.strip():
            raise ValidationError('A project role is required.')
        validate_partial_date(self.start_precision, self.start_year, self.start_month, self.start_day, 'Start')
        validate_partial_date(self.end_precision, self.end_year, self.end_month, self.end_day, 'End')
        if self.is_ongoing and (self.end_precision or any(
                value is not None for value in (self.end_year, self.end_month, self.end_day))):
            raise ValidationError('An ongoing project cannot have an end date.')
        start = partial_date_bounds(self.start_precision, self.start_year, self.start_month, self.start_day)
        end = partial_date_bounds(self.end_precision, self.end_year, self.end_month, self.end_day, end=True)
        if start and end and start > end:
            raise ValidationError('The end date cannot precede the start date.')


class ProjectSection(Publication):
    class Kind(models.TextChoices):
        PROBLEM = 'problem', 'Problem'
        SOLUTION = 'solution', 'Solution'
        ARCHITECTURE = 'architecture', 'Architecture'
        OUTCOME = 'outcome', 'Outcome'
        LESSONS = 'lessons', 'Lessons'
        CUSTOM = 'custom', 'Custom section'

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='sections')
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.CUSTOM)
    slug = models.SlugField(max_length=120)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ProjectSectionPublicManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['project', 'slug'], name='unique_portfolio_section_slug')]

    def clean(self):
        super().clean()
        if not self.title.strip():
            raise ValidationError('A section title is required.')
        if not self.body.strip():
            raise ValidationError('A section body is required.')


class ProjectMetric(Timestamped):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='metrics')
    label = models.CharField(max_length=160)
    value = models.CharField(max_length=160)
    evidence_note = models.TextField(blank=True)
    claim_approved = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ProjectMetricPublicManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['project', 'label'], name='unique_portfolio_metric_label')]

    def clean(self):
        super().clean()
        if not self.label.strip() or not self.value.strip():
            raise ValidationError('A metric needs a label and a value.')
        if self.claim_approved and not self.evidence_note.strip():
            raise ValidationError('An approved public claim requires an evidence note.')


class ProjectLink(Timestamped):
    class Kind(models.TextChoices):
        REPOSITORY = 'repository', 'Source repository'
        DEMO = 'demo', 'Live demo'
        WRITEUP = 'writeup', 'Write-up'
        OTHER = 'other', 'Other link'

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='links')
    label = models.CharField(max_length=120)
    url = models.URLField(max_length=500, validators=[URLValidator(schemes=['http', 'https'])])
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.OTHER)
    is_public = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ProjectLinkPublicManager()

    def clean(self):
        super().clean()
        if not self.label.strip():
            raise ValidationError('A link label is required.')
        validate_http_url(self.url, 'The link URL')


class ProjectMedia(Timestamped):
    class Role(models.TextChoices):
        COVER = 'cover', 'Cover image'
        GALLERY = 'gallery', 'Gallery image'
        ARCHITECTURE = 'architecture', 'Architecture diagram'

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='project_media')
    asset = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, related_name='project_media')
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.GALLERY)
    caption = models.CharField(max_length=300, blank=True)
    position = models.PositiveIntegerField(default=0)
    is_confidential = models.BooleanField(default=False)
    objects = models.Manager()
    public = ProjectMediaPublicManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['project', 'asset', 'role'], name='unique_portfolio_project_media')]

    def clean(self):
        super().clean()
        if self.asset_id and self.asset.resource_type != 'image':
            raise ValidationError('Portfolio media must be an image.')


# ---------------------------------------------------------------------------
# Phase 12 — article taxonomy and editorial data
# ---------------------------------------------------------------------------

class ArticleTaxonomy(Publication):
    """Shared profile-scoped name/slug fields for editorial categories and tags."""
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='+')
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=120)
    description = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        abstract = True

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A name is required.')
        if not self.slug.strip():
            raise ValidationError('A slug is required.')


class Category(ArticleTaxonomy):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='article_categories')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_article_category_slug')]


class Tag(ArticleTaxonomy):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='article_tags')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_article_tag_slug')]


def visible_article_filter(prefix='article__'):
    """Parent visibility shared by publicly renderable article children."""
    now = timezone.now()
    return {
        f'{prefix}status': 'published',
        f'{prefix}publish_at__lte': now,
        f'{prefix}profile__status': 'published',
        f'{prefix}profile__publish_at__lte': now,
    }


class ReferencePublicManager(models.Manager):
    def get_queryset(self):
        return super().get_queryset().filter(**visible_article_filter(), is_public=True)


class Article(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='articles')
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='articles')
    tags = models.ManyToManyField(Tag, blank=True, related_name='articles')
    title = models.CharField(max_length=200)
    subtitle = models.CharField(max_length=250, blank=True)
    excerpt = models.TextField(blank=True)
    slug = models.SlugField(max_length=120)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    cover = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True,
                              related_name='article_covers')
    body = models.JSONField(default=empty_document, blank=True)
    body_schema_version = models.PositiveIntegerField(default=TIPTAP_SCHEMA_VERSION)
    plain_text = models.TextField(blank=True, editable=False)
    safe_html = models.TextField(blank=True, editable=False)
    reading_time = models.PositiveIntegerField(default=0, editable=False)
    headings = models.JSONField(default=list, blank=True, editable=False)
    meta_title = models.CharField(max_length=200, blank=True)
    meta_description = models.CharField(max_length=300, blank=True)
    canonical_url = models.URLField(max_length=500, blank=True,
                                    validators=[URLValidator(schemes=['http', 'https'])])
    noindex = models.BooleanField(default=False)
    featured = models.BooleanField(default=False)
    featured_order = models.PositiveIntegerField(default=0)
    private_note = models.TextField(blank=True)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_article_slug')]

    def __str__(self):
        return self.title

    @property
    def published_at(self):
        return self.publish_at

    def clean(self):
        super().clean()
        if not self.title.strip():
            raise ValidationError('An article title is required.')
        if not self.slug.strip():
            raise ValidationError('An article slug is required.')
        derived = render_tiptap(self.body, schema_version=self.body_schema_version)
        self.body = derived['body']
        self.plain_text = derived['plain_text']
        self.safe_html = derived['safe_html']
        self.reading_time = derived['reading_time']
        self.headings = derived['headings']
        validate_http_url(self.canonical_url, 'The canonical URL')


class ArticleRevision(Timestamped):
    article = models.ForeignKey(Article, on_delete=models.CASCADE, related_name='revisions')
    revision = models.PositiveIntegerField()
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    event = models.CharField(max_length=32)
    title = models.CharField(max_length=200)
    subtitle = models.CharField(max_length=250, blank=True)
    excerpt = models.TextField(blank=True)
    slug = models.SlugField(max_length=120)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    cover = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True, related_name='+')
    category_name = models.CharField(max_length=160, blank=True)
    category_slug = models.SlugField(max_length=120, blank=True)
    tag_slugs = models.JSONField(default=list, blank=True)
    body = models.JSONField(default=empty_document, blank=True)
    body_schema_version = models.PositiveIntegerField(default=TIPTAP_SCHEMA_VERSION)
    plain_text = models.TextField(blank=True)
    safe_html = models.TextField(blank=True)
    reading_time = models.PositiveIntegerField(default=0)
    headings = models.JSONField(default=list, blank=True)
    meta_title = models.CharField(max_length=200, blank=True)
    meta_description = models.CharField(max_length=300, blank=True)
    canonical_url = models.URLField(max_length=500, blank=True)
    noindex = models.BooleanField(default=False)
    featured = models.BooleanField(default=False)
    featured_order = models.PositiveIntegerField(default=0)
    objects = models.Manager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['article', 'revision'], name='unique_article_revision')]

    def __str__(self):
        return f'{self.article_id} · revision {self.revision}'


class Reference(Timestamped):
    class Kind(models.TextChoices):
        SOURCE = 'source', 'Source'
        FURTHER_READING = 'further_reading', 'Further reading'
        REPOSITORY = 'repository', 'Repository'
        OTHER = 'other', 'Other'

    article = models.ForeignKey(Article, on_delete=models.CASCADE, related_name='references')
    label = models.CharField(max_length=120)
    url = models.URLField(max_length=500, validators=[URLValidator(schemes=['http', 'https'])])
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.OTHER)
    note = models.TextField(blank=True)
    is_public = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ReferencePublicManager()

    def __str__(self):
        return self.label

    def clean(self):
        super().clean()
        if not self.label.strip():
            raise ValidationError('A reference label is required.')
        validate_http_url(self.url, 'The reference URL')


class GalleryTaxonomy(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='+')
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=120)
    position = models.PositiveIntegerField(default=0)
    public = ChildPublishedManager()

    class Meta:
        abstract = True


class Album(GalleryTaxonomy):
    description = models.TextField(blank=True)
    cover = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True, related_name='+')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_gallery_album_slug')]


class GalleryPublicManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(
            asset__visibility='public', asset__upload_status='ready', asset__resource_type='image')


class GalleryEntry(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='gallery_entries')
    asset = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, related_name='gallery_entries')
    album = models.ForeignKey(Album, on_delete=models.PROTECT, null=True, blank=True, related_name='entries')
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    caption = models.CharField(max_length=500, blank=True)
    story = models.TextField(blank=True)
    date_precision = models.CharField(max_length=5, choices=DATE_PRECISION_CHOICES, blank=True)
    date_year = models.PositiveSmallIntegerField(null=True, blank=True)
    date_month = models.PositiveSmallIntegerField(null=True, blank=True)
    date_day = models.PositiveSmallIntegerField(null=True, blank=True)
    location = models.CharField(max_length=250, blank=True)
    credit = models.CharField(max_length=250, blank=True)
    alt = models.CharField(max_length=250)
    featured = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = GalleryPublicManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_gallery_entry_slug')]

    def clean(self):
        super().clean()
        validate_partial_date(self.date_precision, self.date_year, self.date_month, self.date_day, 'Date taken')
        if not self.title.strip() or not self.alt.strip():
            raise ValidationError('A title and alt text are required.')
        if self.album_id and self.album.profile_id != self.profile_id:
            raise ValidationError('Album must belong to the same profile.')


class ProfessionalContent(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='+')
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    description = models.TextField(blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    public_url = models.URLField(max_length=500, blank=True)
    image = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True, related_name='+')
    video_id = models.CharField(max_length=11, blank=True)
    video_rights_approved = models.BooleanField(default=False)
    attachment = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True, related_name='+')
    attachment_rights_approved = models.BooleanField(default=False)
    metric_label = models.CharField(max_length=150, blank=True)
    metric_value = models.CharField(max_length=150, blank=True)
    metric_verified = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        abstract = True

    def clean(self):
        super().clean()
        if not self.title.strip():
            raise ValidationError('A title is required.')
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError('The end date cannot precede the start date.')
        validate_http_url(self.public_url, 'The public URL')
        if self.video_id:
            import re
            if not re.fullmatch(r'[A-Za-z0-9_-]{11}', self.video_id):
                raise ValidationError('Use a valid YouTube video ID.')
        if self.image_id and (self.image.upload_status != 'ready' or self.image.resource_type != 'image'):
            raise ValidationError('Choose a ready image.')
        if self.attachment_id and (self.attachment.upload_status != 'ready' or self.attachment.resource_type != 'image'):
            raise ValidationError('Choose a ready media-library attachment.')


class Initiative(ProfessionalContent):
    class Stage(models.TextChoices):
        ACTIVE = 'active', 'Active'
        EXPERIMENT = 'experiment', 'Experiment'
        FUTURE = 'future', 'Future'

    stage = models.CharField(max_length=12, choices=Stage.choices, default=Stage.ACTIVE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_initiative_slug')]


class Programme(ProfessionalContent):
    initiative = models.ForeignKey(Initiative, null=True, blank=True, on_delete=models.PROTECT, related_name='programmes')
    launch_date = models.DateField(null=True, blank=True)
    duration_weeks = models.PositiveSmallIntegerField(null=True, blank=True)
    areas = models.JSONField(default=list, blank=True)
    certificates = models.JSONField(default=list, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_programme_slug')]

    def clean(self):
        super().clean()
        validate_lines(self.areas, 'Programme areas', max_items=30, max_length=200)
        validate_lines(self.certificates, 'Certificates', max_items=20, max_length=200)
        if self.initiative_id and self.initiative.profile_id != self.profile_id:
            raise ValidationError('Initiative must belong to the same profile.')


class TeachingResource(ProfessionalContent):
    programme = models.ForeignKey(Programme, null=True, blank=True, on_delete=models.PROTECT, related_name='resources')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_teaching_resource_slug')]

    def clean(self):
        super().clean()
        if self.programme_id and self.programme.profile_id != self.profile_id:
            raise ValidationError('Programme must belong to the same profile.')


class SpeakingEvent(ProfessionalContent):
    location = models.CharField(max_length=250, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_speaking_event_slug')]


class MediaAppearance(ProfessionalContent):
    outlet = models.CharField(max_length=200, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_media_appearance_slug')]


class Influence(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='influences')
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    contribution = models.TextField(blank=True)
    category = models.CharField(max_length=120, blank=True)
    public_url = models.URLField(max_length=500, blank=True)
    book_title = models.CharField(max_length=250, blank=True)
    book_url = models.URLField(max_length=500, blank=True)
    private_note = models.TextField(blank=True)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_influence_slug')]

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A name is required.')
        validate_http_url(self.public_url, 'The public URL')
        validate_http_url(self.book_url, 'The book URL')


class Service(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='services')
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=120)
    contribution = models.TextField(blank=True)
    category = models.CharField(max_length=120, blank=True)
    public_url = models.URLField(max_length=500, blank=True)
    enquiry_url = models.URLField(max_length=500, blank=True)
    available = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    deliverables = models.TextField(blank=True, help_text='One deliverable per line.')
    # The technologies a service uses, chosen from the skills.
    skills = models.ManyToManyField('Skill', blank=True, related_name='services')
    related_projects = models.ManyToManyField('Project', blank=True, related_name='services')
    # The code of an EnquiryType (see below). Stored as text so a message or service keeps its type's code.
    enquiry_type = models.CharField(max_length=60, default='other')

    # Phase R10: optional price. Shown only when the owner turns on "Service prices" (SiteFeatures) and the mode is
    # not "hidden". "from" shows "From ₦… / $…" (one or both amounts); "quote" shows "Contact for a quote".
    class PriceMode(models.TextChoices):
        HIDDEN = 'hidden', 'Do not show a price'
        FROM = 'from', 'From a starting price'
        QUOTE = 'quote', 'Contact for a quote'

    class PriceUnit(models.TextChoices):
        PROJECT = 'project', 'per project'
        MONTH = 'month', 'per month'
        DAY = 'day', 'per day'
        HOUR = 'hour', 'per hour'

    price_mode = models.CharField(max_length=10, choices=PriceMode.choices, default=PriceMode.HIDDEN)
    price_ngn = models.PositiveBigIntegerField(null=True, blank=True)
    price_usd = models.PositiveIntegerField(null=True, blank=True)
    price_unit = models.CharField(max_length=10, choices=PriceUnit.choices, default=PriceUnit.PROJECT)
    price_note = models.CharField(max_length=120, blank=True)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_service_slug')]

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A name is required.')
        if not EnquiryType.objects.filter(code=self.enquiry_type).exists():
            raise ValidationError({'enquiry_type': 'Choose an enquiry type from the list.'})
        validate_http_url(self.public_url, 'The public URL')
        validate_http_url(self.enquiry_url, 'The enquiry URL')
        if self.price_mode == self.PriceMode.FROM and not (self.price_ngn or self.price_usd):
            raise ValidationError({'price_ngn': 'Enter a starting price in naira, in dollars, or both.'})
        if self.price_ngn is not None and self.price_ngn > 10 ** 12 or self.price_usd is not None and self.price_usd > 10 ** 9:
            raise ValidationError({'price_ngn': 'That price is too large.'})


class SiteFeatures(Timestamped):
    """Optional sections the owner switches on (phase R10). Everything starts off."""
    profile = models.OneToOneField(SiteProfile, on_delete=models.CASCADE, related_name='features')
    testimonials = models.BooleanField(default=False)
    service_pricing = models.BooleanField(default=False)
    links_page = models.BooleanField(default=False)
    # Phase R10 part 2.
    faq = models.BooleanField(default=False)
    awards = models.BooleanField(default=False)
    languages = models.BooleanField(default=False)
    # Phase R10 part 3: the /speaking and /library pages.
    speaking_page = models.BooleanField(default=False)
    library = models.BooleanField(default=False)
    revision = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')


class Testimonial(Publication):
    """A quote from a client, colleague, manager or student (phase R10). Published only with the owner's confirmation
    that they have the author's permission."""
    class Relationship(models.TextChoices):
        CLIENT = 'client', 'Client'
        COLLEAGUE = 'colleague', 'Colleague'
        MANAGER = 'manager', 'Manager'
        STUDENT = 'student', 'Student'
        PARTNER = 'partner', 'Partner'
        OTHER = 'other', 'Other'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='testimonials')
    slug = models.SlugField(max_length=120)
    quote = models.TextField(max_length=1200)
    author_name = models.CharField(max_length=120)
    author_role = models.CharField(max_length=120, blank=True)
    author_company = models.CharField(max_length=120, blank=True)
    author_url = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])
    photo = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True, related_name='+')
    relationship = models.CharField(max_length=12, choices=Relationship.choices, default=Relationship.CLIENT)
    project = models.ForeignKey('Project', on_delete=models.SET_NULL, null=True, blank=True, related_name='testimonials')
    service = models.ForeignKey(Service, on_delete=models.SET_NULL, null=True, blank=True, related_name='testimonials')
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    featured = models.BooleanField(default=False)
    permission_confirmed = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_testimonial_slug')]

    def clean(self):
        super().clean()
        if not self.quote.strip() or not self.author_name.strip():
            raise ValidationError('A quote and the name of the person are required.')
        if self.status == self.Status.PUBLISHED and not self.permission_confirmed:
            raise ValidationError({'permission_confirmed': 'Confirm you have permission to publish this testimonial.'})
        validate_http_url(self.author_url, 'The profile link')
        if self.photo_id and (self.photo.upload_status != 'ready' or self.photo.resource_type != 'image'):
            raise ValidationError({'photo': 'Choose a ready image from the media library.'})
        for name, related in (('project', self.project), ('service', self.service)):
            if related is not None and related.profile_id != self.profile_id:
                raise ValidationError({name: 'Choose one from this profile.'})
        if self.year is not None and not 1950 <= self.year <= 2100:
            raise ValidationError({'year': 'Enter a year such as 2025.'})


class LinkItem(Publication):
    """One button on the /links page (phase R10): a title and an address on this site or elsewhere."""
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='link_items')
    slug = models.SlugField(max_length=120)
    title = models.CharField(max_length=80)
    description = models.CharField(max_length=120, blank=True)
    url = models.CharField(max_length=500)
    highlight = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_link_item_slug')]

    def clean(self):
        from .chrome import link_error
        super().clean()
        if not self.title.strip():
            raise ValidationError({'title': 'A button needs a title.'})
        message = link_error(self.url)
        if message:
            raise ValidationError({'url': message})


class _ListItem(Publication):
    """Phase R10 part 2: a short ordered item of a profile (stat, step, question, award, language). "Published" means shown.
    Each subclass defines its own ``profile`` foreign key (with its related name)."""
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        abstract = True

    @staticmethod
    def require(**values):
        missing = {name: 'This field is required.' for name, value in values.items() if not str(value or '').strip()}
        if missing:
            raise ValidationError(missing)


class Stat(_ListItem):
    """A number on the home page stats band, e.g. "120" "+" "students taught". Only verified facts belong here."""
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='stats')
    value = models.CharField(max_length=12)
    suffix = models.CharField(max_length=4, blank=True)
    label = models.CharField(max_length=60)
    source_note = models.CharField(max_length=200, blank=True, help_text='Private: where the number comes from.')

    def clean(self):
        super().clean()
        self.require(value=self.value, label=self.label)


class ProcessStep(_ListItem):
    """One step of "How I work" on the Services page."""
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='process_steps')
    title = models.CharField(max_length=80)
    description = models.CharField(max_length=300, blank=True)

    def clean(self):
        super().clean()
        self.require(title=self.title)


class FaqItem(_ListItem):
    """A question and answer, shown on Services, Contact or both (general)."""
    class Scope(models.TextChoices):
        GENERAL = 'general', 'Services and Contact'
        SERVICES = 'services', 'Services page'
        CONTACT = 'contact', 'Contact page'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='faqs')
    question = models.CharField(max_length=200)
    answer = models.TextField(max_length=3000)
    scope = models.CharField(max_length=10, choices=Scope.choices, default=Scope.GENERAL)

    def clean(self):
        super().clean()
        self.require(question=self.question, answer=self.answer)


class Award(_ListItem):
    """An award or honour, shown on the Experience page."""
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='awards')
    title = models.CharField(max_length=160)
    issuer = models.CharField(max_length=160, blank=True)
    year = models.PositiveSmallIntegerField(null=True, blank=True)
    description = models.CharField(max_length=500, blank=True)
    url = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])

    def clean(self):
        super().clean()
        self.require(title=self.title)
        validate_http_url(self.url, 'The link')
        if self.year is not None and not 1950 <= self.year <= 2100:
            raise ValidationError({'year': 'Enter a year such as 2025.'})


class Language(_ListItem):
    """A spoken language and how well, shown on the Experience page."""
    class Proficiency(models.TextChoices):
        NATIVE = 'native', 'Native'
        FLUENT = 'fluent', 'Fluent'
        PROFESSIONAL = 'professional', 'Professional working'
        CONVERSATIONAL = 'conversational', 'Conversational'
        BASIC = 'basic', 'Basic'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='languages')
    name = models.CharField(max_length=60)
    proficiency = models.CharField(max_length=14, choices=Proficiency.choices, default=Proficiency.FLUENT)

    def clean(self):
        super().clean()
        self.require(name=self.name)


class SpeakingTopic(_ListItem):
    """A topic the owner speaks on (phase R10 part 3), shown on /speaking."""
    FORMATS = {'keynote': 'Keynote', 'talk': 'Talk', 'workshop': 'Workshop', 'panel': 'Panel', 'podcast': 'Podcast',
               'training': 'Training'}
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='speaking_topics')
    title = models.CharField(max_length=120)
    summary = models.CharField(max_length=600, blank=True)
    formats = models.JSONField(default=list, blank=True)
    audience = models.CharField(max_length=120, blank=True)
    duration = models.CharField(max_length=60, blank=True)

    def clean(self):
        super().clean()
        self.require(title=self.title)
        if not isinstance(self.formats, list) or any(item not in self.FORMATS for item in self.formats) \
                or len(set(self.formats)) != len(self.formats):
            raise ValidationError({'formats': 'Choose formats from the list.'})
        self.formats = [key for key in self.FORMATS if key in self.formats]  # a stable order


class Book(_ListItem):
    """A book on the /library page (phase R10 part 3)."""
    class Shelf(models.TextChoices):
        READING = 'reading', 'Reading now'
        READ = 'read', 'Read'
        WANT = 'want', 'Want to read'

    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='books')
    title = models.CharField(max_length=200)
    author = models.CharField(max_length=160, blank=True)
    shelf = models.CharField(max_length=8, choices=Shelf.choices, default=Shelf.READ)
    note = models.CharField(max_length=500, blank=True, help_text='Why it matters to you (public).')
    url = models.URLField(max_length=500, blank=True, validators=[URLValidator(schemes=['http', 'https'])])
    cover = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, null=True, blank=True, related_name='+')

    def clean(self):
        super().clean()
        self.require(title=self.title)
        validate_http_url(self.url, 'The link')
        if self.cover_id and (self.cover.upload_status != 'ready' or self.cover.resource_type != 'image'):
            raise ValidationError({'cover': 'Choose a ready image from the media library.'})


class Quote(_ListItem):
    """A quotation on the /library page (phase R10 part 3), as text rather than an image of text."""
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='quotes')
    text = models.TextField(max_length=600)
    author = models.CharField(max_length=160, blank=True)
    source = models.CharField(max_length=200, blank=True)

    def clean(self):
        super().clean()
        self.require(text=self.text)


class EnquiryType(Timestamped):
    """A kind of enquiry on the contact form (Web project, Job, ...). The owner adds more from the Studio.

    `code` is what services and contact messages store; it never changes once created, so renaming the label later
    would not break old messages. The type with code 'other' is the default and always exists (seeded by migration).
    """
    OTHER = 'other'
    code = models.SlugField(max_length=60, unique=True)
    label = models.CharField(max_length=80, unique=True)

    class Meta:
        ordering = [models.functions.Lower('label'), 'id']

    def __str__(self):
        return self.label


def enquiry_types():
    """Every enquiry type, A to Z by label, with "Other" last: [{'value': code, 'label': label}, ...]."""
    items = list(EnquiryType.objects.order_by(models.functions.Lower('label'), 'id'))
    items.sort(key=lambda item: item.code == EnquiryType.OTHER)
    return [{'value': item.code, 'label': item.label} for item in items]


def enquiry_label(code):
    """The label for a stored code; the code itself (tidied) if its type is gone."""
    item = EnquiryType.objects.filter(code=code).only('label').first()
    return item.label if item else str(code).replace('_', ' ').capitalize()


class ContactMessage(Timestamped):
    submission_key = models.UUIDField(unique=True, default=uuid.uuid4, editable=False)
    enquiry_type = models.CharField(max_length=60, default=EnquiryType.OTHER)
    name = models.CharField(max_length=120)
    email = models.EmailField(max_length=254)
    subject = models.CharField(max_length=180)
    message = models.TextField()
    consent = models.BooleanField(default=False)
    status = models.CharField(max_length=12, choices=[('unread', 'Unread'), ('read', 'Read'), ('archived', 'Archived')], default='unread')
    delivery_state = models.CharField(max_length=12, choices=[('pending', 'Pending'), ('sending', 'Sending'),
                                       ('sent', 'Sent'), ('failed', 'Failed')], default='pending')
    delivery_id = models.CharField(max_length=200, blank=True)
    first_delivery_attempted_at = models.DateTimeField(null=True, blank=True)
    delivery_attempted_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)


class AnalyticsDaily(models.Model):
    """Aggregate-only analytics row. Never contains IP, user-agent, cookie or payload data."""
    day = models.DateField()
    path = models.CharField(max_length=200)
    event_type = models.CharField(max_length=32)
    views = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['day', 'path', 'event_type'], name='unique_analytics_daily_key')]
        indexes = [models.Index(fields=['day', 'event_type'], name='analytics_day_event_idx'),
                   models.Index(fields=['day', 'path'], name='analytics_day_path_idx')]

    def __str__(self):
        return f'{self.day.isoformat()} {self.path} {self.event_type}'


class AdminAuditEvent(models.Model):
    """Sanitized administrative mutation record: actor, action, object and time only."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='admin_audit_events')
    action = models.CharField(max_length=80)
    object_type = models.CharField(max_length=80)
    object_id = models.CharField(max_length=120, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    metadata = models.JSONField(default=dict)

    class Meta:
        indexes = [models.Index(fields=['-timestamp'], name='admin_audit_ts_idx'),
                   models.Index(fields=['action', 'timestamp'], name='admin_audit_action_idx')]

    def __str__(self):
        return f'{self.action} {self.object_type}'


class PrivacySettings(models.Model):
    """Singleton privacy controls exposed to the owner and summarized publicly."""
    id = models.PositiveSmallIntegerField(primary_key=True, default=1)
    analytics_enabled = models.BooleanField(default=True)
    analytics_retention_days = models.PositiveIntegerField(default=90)
    audit_retention_days = models.PositiveIntegerField(default=365)
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='+')

    class Meta:
        constraints = [
            models.CheckConstraint(condition=models.Q(analytics_retention_days__gte=1, analytics_retention_days__lte=365),
                                   name='analytics_retention_bounds'),
            models.CheckConstraint(condition=models.Q(audit_retention_days__gte=30, audit_retention_days__lte=3650),
                                   name='audit_retention_bounds'),
        ]

    def clean(self):
        super().clean()
        if not 1 <= self.analytics_retention_days <= 365:
            raise ValidationError('Analytics retention must be between 1 and 365 days.')
        if not 30 <= self.audit_retention_days <= 3650:
            raise ValidationError('Audit retention must be between 30 and 3650 days.')

    @classmethod
    def current(cls):
        from django.conf import settings
        item, _ = cls.objects.get_or_create(pk=1, defaults={
            'analytics_enabled': settings.ANALYTICS_ENABLED,
            'analytics_retention_days': settings.ANALYTICS_RETENTION_DAYS,
            'audit_retention_days': settings.ANALYTICS_AUDIT_RETENTION_DAYS,
        })
        return item
