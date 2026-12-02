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
        return self.filter(status='published', approved=True, publish_at__lte=timezone.now())


class PublishedManager(models.Manager.from_queryset(PublicQuerySet)):
    def get_queryset(self):
        return super().get_queryset().visible()


class ChildPublishedManager(PublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(
            profile__status='published', profile__approved=True, profile__publish_at__lte=timezone.now(),
        )


class SocialPublishedManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(
            profile__site_settings__status='published', profile__site_settings__approved=True,
            profile__site_settings__publish_at__lte=timezone.now(), profile__site_settings__show_social_links=True,
        )


class IdentityPublicManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(is_private=False)


class Publication(Timestamped):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        PUBLISHED = 'published', 'Published'
        ARCHIVED = 'archived', 'Archived'

    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    approved = models.BooleanField(default=False)
    publish_at = models.DateTimeField(null=True, blank=True)
    revision = models.PositiveIntegerField(default=1)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='+')
    objects = PublicQuerySet.as_manager()
    public = PublishedManager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        """Persist a publication and its invalidation intent in one transaction.

        Bulk updates and raw SQL do not call model save and must not be treated
        as covered by this mechanism.
        """
        db = kwargs.get('using') or router.db_for_write(type(self), instance=self)
        fields = ['status', 'approved', 'publish_at', 'revision']
        fields += [name for name in ('slug', 'is_private', 'is_confidential', 'consent') if hasattr(self, name)]
        if self._meta.model_name == 'galleryentry':
            fields += ['asset__visibility', 'asset__upload_status', 'asset__resource_type']
        with transaction.atomic(using=db):
            previous = type(self)._base_manager.using(db).filter(pk=self.pk).values(*fields).first() if self.pk else None
            super().save(*args, **kwargs)
            current = type(self)._base_manager.using(db).filter(pk=self.pk).values(*fields).get()

            def relevant(row):
                return bool(row and row['status'] == 'published' and row['approved'] and row['publish_at']
                            and not row.get('is_private', False) and not row.get('is_confidential', False)
                            and row.get('consent', True)
                            and row.get('asset__visibility', 'public') == 'public'
                            and row.get('asset__upload_status', 'ready') == 'ready'
                            and row.get('asset__resource_type', 'image') == 'image')

            if relevant(previous) or relevant(current):
                PublicationInvalidationEvent.objects.using(db).create(
                    content_type=self._meta.model_name, content_id=self.pk,
                    event_type='updated' if previous else 'created',
                    previous_slug=(previous.get('slug', '') if relevant(previous) else ''),
                    current_slug=(current.get('slug', '') if relevant(current) else ''),
                    revision=current['revision'], categories=[self._meta.model_name],
                )


class PublicationInvalidationEvent(models.Model):
    """Private durable intent; never stores publication content or credentials."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    content_type = models.CharField(max_length=80)
    content_id = models.PositiveBigIntegerField()
    event_type = models.CharField(max_length=24)
    previous_slug = models.SlugField(max_length=120, blank=True)
    current_slug = models.SlugField(max_length=120, blank=True)
    revision = models.PositiveIntegerField()
    categories = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=16, default='pending', choices=[
        ('pending', 'Pending'), ('processing', 'Processing'), ('completed', 'Completed'), ('failed', 'Failed')])
    attempts = models.PositiveIntegerField(default=0)
    next_retry_at = models.DateTimeField(null=True, blank=True)
    lease_id = models.UUIDField(null=True, blank=True)
    lease_expires_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    failure_code = models.CharField(max_length=80, blank=True)

    class Meta:
        indexes = [models.Index(fields=['status', 'next_retry_at', 'created_at'], name='pub_event_due_idx'),
                   models.Index(fields=['status', 'lease_expires_at'], name='pub_event_lease_idx')]


class Slugged(models.Model):
    slug = models.SlugField(max_length=120, unique=True)

    class Meta:
        abstract = True


class SiteProfile(Publication, Slugged):
    display_name = models.CharField(max_length=150)
    headline = models.CharField(max_length=250, blank=True)
    bio = models.TextField(blank=True)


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
    public = ChildPublishedManager()


class SocialLink(Publication, Slugged):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='social_links')
    label = models.CharField(max_length=80)
    url = models.URLField(max_length=500, validators=[URLValidator(schemes=['http', 'https'])])
    position = models.PositiveIntegerField(default=0)
    public = SocialPublishedManager()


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
    visibility = models.CharField(max_length=10, choices=Visibility.choices, default=Visibility.PRIVATE)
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
        f'{prefix}approved': True,
        f'{prefix}publish_at__lte': now,
        f'{prefix}is_confidential': False,
        f'{prefix}profile__status': 'published',
        f'{prefix}profile__approved': True,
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


class Technology(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='technologies')
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=120)
    position = models.PositiveIntegerField(default=0)
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_portfolio_technology_slug')]

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A technology name is required.')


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
    category = models.CharField(max_length=100)
    classification = models.CharField(max_length=20, choices=Classification.choices, default=Classification.CREATIVE_WORK)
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
    technologies = models.ManyToManyField(Technology, blank=True, related_name='projects')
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
        if not self.category.strip():
            raise ValidationError('A project category is required.')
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
        f'{prefix}approved': True,
        f'{prefix}publish_at__lte': now,
        f'{prefix}profile__status': 'published',
        f'{prefix}profile__approved': True,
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
    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_gallery_album_slug')]


class GalleryCategory(GalleryTaxonomy):
    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_gallery_category_slug')]


class GalleryTag(GalleryTaxonomy):
    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_gallery_tag_slug')]


class GalleryPublicManager(ChildPublishedManager):
    def get_queryset(self):
        return super().get_queryset().filter(
            consent=True, asset__visibility='public', asset__upload_status='ready', asset__resource_type='image')


class GalleryEntry(Publication):
    profile = models.ForeignKey(SiteProfile, on_delete=models.CASCADE, related_name='gallery_entries')
    asset = models.ForeignKey(MediaAsset, on_delete=models.PROTECT, related_name='gallery_entries')
    album = models.ForeignKey(Album, on_delete=models.PROTECT, null=True, blank=True, related_name='entries')
    category = models.ForeignKey(GalleryCategory, on_delete=models.PROTECT, null=True, blank=True, related_name='entries')
    tags = models.ManyToManyField(GalleryTag, blank=True, related_name='entries')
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
    consent = models.BooleanField(default=False)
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
        if self.category_id and self.category.profile_id != self.profile_id:
            raise ValidationError('Category must belong to the same profile.')
        if self.status == 'published' and self.approved and not self.consent:
            raise ValidationError('Consent is required for publication.')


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
    objects = models.Manager()
    public = ChildPublishedManager()

    class Meta:
        constraints = [models.UniqueConstraint(fields=['profile', 'slug'], name='unique_service_slug')]

    def clean(self):
        super().clean()
        if not self.name.strip():
            raise ValidationError('A name is required.')
        validate_http_url(self.public_url, 'The public URL')
        validate_http_url(self.enquiry_url, 'The enquiry URL')


class ContactMessage(Timestamped):
    submission_key = models.UUIDField(unique=True, default=uuid.uuid4, editable=False)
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


class NewsletterSubscriber(Timestamped):
    """Private newsletter data; no subscriber is opted in by default."""
    email = models.EmailField(max_length=254, unique=True)
    status = models.CharField(max_length=16, choices=[
        ('pending', 'Pending'), ('confirmed', 'Confirmed'), ('unsubscribed', 'Unsubscribed'),
    ], default='pending')
    consent_requested_at = models.DateTimeField(null=True, blank=True)
    privacy_policy_version = models.CharField(max_length=80, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    unsubscribed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(models.functions.Lower('email'), name='newsletter_subscriber_email_ci')]
        indexes = [models.Index(fields=['status', 'created_at'], name='news_sub_status_created'),
                   models.Index(fields=['confirmed_at'], name='news_sub_confirmed')]


class NewsletterToken(models.Model):
    subscriber = models.ForeignKey(NewsletterSubscriber, on_delete=models.CASCADE, related_name='tokens')
    purpose = models.CharField(max_length=16, choices=[('confirm', 'Confirm'), ('unsubscribe', 'Unsubscribe')])
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class NewsletterSuppression(Timestamped):
    email = models.EmailField(max_length=254, unique=True)
    reason = models.CharField(max_length=32, default='unsubscribe')

    class Meta:
        constraints = [models.UniqueConstraint(models.functions.Lower('email'), name='newsletter_suppression_email_ci')]


class NewsletterCampaign(Timestamped):
    title = models.CharField(max_length=180, blank=True)
    subject = models.CharField(max_length=180)
    preview_text = models.CharField(max_length=250, blank=True)
    body = models.TextField()
    rich_body = models.JSONField(null=True, blank=True)
    cover_asset_id = models.PositiveBigIntegerField(null=True, blank=True)
    cover_alt = models.CharField(max_length=200, blank=True)
    revision = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=16, choices=[
        ('draft', 'Draft'), ('approved', 'Approved'), ('sending', 'Sending'), ('sent', 'Sent'),
        ('paused', 'Paused'), ('cancelled', 'Cancelled'), ('archived', 'Archived'), ('completed', 'Completed'),
    ], default='draft')
    snapshot = models.JSONField(null=True, blank=True)


class NewsletterDelivery(Timestamped):
    campaign = models.ForeignKey(NewsletterCampaign, on_delete=models.CASCADE, related_name='deliveries')
    subscriber = models.ForeignKey(NewsletterSubscriber, on_delete=models.PROTECT, related_name='deliveries')
    state = models.CharField(max_length=16, choices=[
        ('pending', 'Pending'), ('sending', 'Sending'), ('sent', 'Sent'), ('failed', 'Failed'),
        ('suppressed', 'Suppressed'), ('processing', 'Processing'), ('accepted', 'Provider accepted'),
        ('uncertain', 'Uncertain'), ('skipped', 'Skipped'), ('cancelled', 'Cancelled'),
        ('retry_scheduled', 'Retry scheduled'),
    ], default='pending')
    provider_id = models.CharField(max_length=200, blank=True)
    attempted_at = models.DateTimeField(null=True, blank=True)
    first_attempted_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    attempts = models.PositiveIntegerField(default=0)
    next_retry_at = models.DateTimeField(null=True, blank=True)
    lease_until = models.DateTimeField(null=True, blank=True)
    claim_id = models.UUIDField(null=True, blank=True)
    failure_class = models.CharField(max_length=40, blank=True)
    provider_status = models.PositiveSmallIntegerField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['campaign', 'subscriber'], name='unique_newsletter_delivery')]
        indexes = [models.Index(fields=['state', 'lease_until'], name='news_delivery_lease'),
                   models.Index(fields=['state', 'next_retry_at'], name='news_delivery_retry')]


class NewsletterDeliveryAttempt(models.Model):
    """Privacy-safe provider attempt record; never stores addresses, tokens or content."""
    delivery = models.ForeignKey(NewsletterDelivery, on_delete=models.CASCADE, related_name='attempt_log')
    claim_id = models.UUIDField()
    started_at = models.DateTimeField(default=timezone.now)
    finished_at = models.DateTimeField(null=True, blank=True)
    outcome = models.CharField(max_length=18, choices=[
        ('claimed', 'Claimed'), ('accepted', 'Accepted'), ('failed', 'Failed'), ('uncertain', 'Uncertain'),
        ('skipped', 'Skipped'), ('cancelled', 'Cancelled'), ('retry_scheduled', 'Retry scheduled'),
        ('lost', 'Lost lease'), ('recovered', 'Recovered'),
    ], default='claimed')
    failure_class = models.CharField(max_length=40, blank=True)
    provider_status = models.PositiveSmallIntegerField(null=True, blank=True)
    provider_id = models.CharField(max_length=200, blank=True)
    next_retry_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['claim_id'], name='news_attempt_claim'),
                   models.Index(fields=['started_at'], name='news_attempt_started')]


class NewsletterRateBucket(models.Model):
    key = models.CharField(max_length=64, unique=True)
    window = models.DateTimeField()
    count = models.PositiveIntegerField(default=0)


class NewsletterCooldown(models.Model):
    """HMAC-keyed per-address cooldown; never stores a raw address or token."""
    key = models.CharField(max_length=64, unique=True)
    until = models.DateTimeField()

    class Meta:
        indexes = [models.Index(fields=['until'], name='news_cooldown_until')]


class NewsletterConsentEvent(models.Model):
    subscriber = models.ForeignKey(NewsletterSubscriber, on_delete=models.CASCADE, related_name='consent_events')
    event = models.CharField(max_length=16)
    privacy_policy_version = models.CharField(max_length=80, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class NewsletterAdminAudit(models.Model):
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=40)
    created_at = models.DateTimeField(auto_now_add=True)


class NewsletterTestDelivery(models.Model):
    campaign = models.ForeignKey(NewsletterCampaign, on_delete=models.CASCADE, related_name='test_deliveries')
    recipient_hash = models.CharField(max_length=64)
    state = models.CharField(max_length=16, choices=[
        ('processing', 'Processing'), ('accepted', 'Accepted'), ('failed', 'Failed'), ('uncertain', 'Uncertain'),
        ('skipped', 'Skipped'),
    ], default='processing')
    provider_id = models.CharField(max_length=200, blank=True)
    snapshot = models.JSONField(null=True, blank=True)
    claim_id = models.UUIDField(null=True, blank=True)
    lease_until = models.DateTimeField(null=True, blank=True)
    attempts = models.PositiveIntegerField(default=0)
    first_attempted_at = models.DateTimeField(null=True, blank=True)
    attempted_at = models.DateTimeField(null=True, blank=True)
    failure_class = models.CharField(max_length=40, blank=True)
    provider_status = models.PositiveSmallIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=['state', 'lease_until'], name='news_test_lease')]


class NewsletterOutboxMessage(Timestamped):
    """Durable transactional email intent; no recipient address or raw token is stored."""
    kind = models.CharField(max_length=20, choices=[
        ('confirm', 'Confirmation'), ('resend', 'Confirmation resend'), ('welcome', 'Welcome'),
        ('replacement', 'Replacement unsubscribe link'),
    ])
    subscriber = models.ForeignKey(NewsletterSubscriber, null=True, blank=True, on_delete=models.SET_NULL,
                                   related_name='outbox_messages')
    recipient_hash = models.CharField(max_length=64)
    token_purpose = models.CharField(max_length=16)
    token_days = models.PositiveIntegerField(default=2)
    state = models.CharField(max_length=16, choices=[
        ('pending', 'Pending'), ('processing', 'Processing'), ('accepted', 'Accepted'), ('failed', 'Failed'),
        ('uncertain', 'Uncertain'), ('skipped', 'Skipped'), ('cancelled', 'Cancelled'),
    ], default='pending')
    provider_id = models.CharField(max_length=200, blank=True)
    attempts = models.PositiveIntegerField(default=0)
    first_attempted_at = models.DateTimeField(null=True, blank=True)
    attempted_at = models.DateTimeField(null=True, blank=True)
    next_retry_at = models.DateTimeField(null=True, blank=True)
    lease_until = models.DateTimeField(null=True, blank=True)
    claim_id = models.UUIDField(null=True, blank=True)
    failure_class = models.CharField(max_length=40, blank=True)
    provider_status = models.PositiveSmallIntegerField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['state', 'lease_until'], name='news_outbox_lease'),
                   models.Index(fields=['state', 'next_retry_at'], name='news_outbox_retry')]


class NewsletterOutboxAttempt(models.Model):
    """Privacy-safe outbox attempt record; never stores addresses, tokens or content."""
    message = models.ForeignKey(NewsletterOutboxMessage, on_delete=models.CASCADE, related_name='attempt_log')
    claim_id = models.UUIDField()
    started_at = models.DateTimeField(default=timezone.now)
    finished_at = models.DateTimeField(null=True, blank=True)
    outcome = models.CharField(max_length=18, choices=[
        ('claimed', 'Claimed'), ('accepted', 'Accepted'), ('failed', 'Failed'), ('uncertain', 'Uncertain'),
        ('skipped', 'Skipped'), ('cancelled', 'Cancelled'), ('retry_scheduled', 'Retry scheduled'),
        ('lost', 'Lost lease'), ('recovered', 'Recovered'),
    ], default='claimed')
    failure_class = models.CharField(max_length=40, blank=True)
    provider_status = models.PositiveSmallIntegerField(null=True, blank=True)
    provider_id = models.CharField(max_length=200, blank=True)
    next_retry_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['claim_id'], name='news_outbox_attempt_claim')]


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
