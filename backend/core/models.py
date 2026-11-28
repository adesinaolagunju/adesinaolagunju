import uuid

from django.conf import settings
from django.db import models
from django.core.validators import URLValidator
from django.utils import timezone


class AdminSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='admin_sessions')
    refresh_id = models.UUIDField(default=uuid.uuid4)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)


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
