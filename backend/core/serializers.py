from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from .models import SiteProfile, SiteSettings, SocialLink


class HealthSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=['ok'], read_only=True)
    timestamp = serializers.DateTimeField(read_only=True)
    request_id = serializers.UUIDField(read_only=True)


class ErrorDetailSerializer(serializers.Serializer):
    code = serializers.CharField(read_only=True)
    message = serializers.CharField(read_only=True)


class ErrorSerializer(serializers.Serializer):
    error = ErrorDetailSerializer(read_only=True)
    timestamp = serializers.DateTimeField(read_only=True)
    request_id = serializers.UUIDField(read_only=True)


PLACEMENTS = (('footer', 'show_in_footer'), ('contact', 'show_on_contact'), ('hero', 'show_in_hero'),
              ('header', 'show_in_header'))


class PublicSocialLinkSerializer(serializers.ModelSerializer):
    """Phase R2: ``platform`` picks the icon; ``placements`` lists where the owner wants the link shown."""
    label = serializers.SerializerMethodField()
    placements = serializers.SerializerMethodField()
    primary = serializers.BooleanField(source='is_primary')

    class Meta:
        model = SocialLink
        fields = ('slug', 'platform', 'label', 'url', 'position', 'placements', 'primary')

    @extend_schema_field(serializers.CharField())
    def get_label(self, obj):
        from .social_platforms import PLATFORMS
        return obj.label.strip() or PLATFORMS.get(obj.platform, ('Link',))[0]

    @extend_schema_field(serializers.ListField(child=serializers.ChoiceField(choices=[name for name, _ in PLACEMENTS])))
    def get_placements(self, obj):
        return [name for name, field in PLACEMENTS if getattr(obj, field)]


class PublicSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteSettings
        fields = ('show_social_links', 'show_resume')


class PublicProfileSerializer(serializers.ModelSerializer):
    settings = serializers.SerializerMethodField()
    social_links = serializers.SerializerMethodField()

    class Meta:
        model = SiteProfile
        fields = ('slug', 'display_name', 'headline', 'bio', 'settings', 'social_links')

    @extend_schema_field(PublicSettingsSerializer(allow_null=True))
    def get_settings(self, obj):
        settings = obj.public_settings if hasattr(obj, 'public_settings') else \
            SiteSettings.objects.filter(profile=obj).first()
        return PublicSettingsSerializer(settings).data if settings else None

    @extend_schema_field(PublicSocialLinkSerializer(many=True))
    def get_social_links(self, obj):
        links = obj.public_social_links if hasattr(obj, 'public_social_links') else \
            SocialLink.public.filter(profile=obj).order_by('position', 'id')
        return PublicSocialLinkSerializer(links, many=True).data


class ProfilePreviewSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteProfile
        fields = ('id', 'slug', 'display_name', 'headline', 'bio', 'brand_statement', 'highlights', 'closing_invitation', 'status', 'publish_at', 'revision')
        read_only_fields = fields


class ProfileUpdateSerializer(serializers.Serializer):
    expected_revision = serializers.IntegerField(min_value=1)
    slug = serializers.SlugField(max_length=120, required=False)
    display_name = serializers.CharField(max_length=150, required=False)
    headline = serializers.CharField(max_length=250, allow_blank=True, required=False)
    bio = serializers.CharField(allow_blank=True, required=False)
    brand_statement = serializers.CharField(max_length=600, allow_blank=True, required=False)
    highlights = serializers.CharField(max_length=1200, allow_blank=True, required=False)
    closing_invitation = serializers.CharField(max_length=200, allow_blank=True, required=False)
    status = serializers.ChoiceField(choices=SiteProfile.Status.choices, required=False)
    publish_at = serializers.DateTimeField(allow_null=True, required=False)

    def validate_brand_statement(self, value):
        if len([line for line in value.splitlines() if line.strip()]) > 3:
            raise serializers.ValidationError('Use at most three lines for the brand statement.')
        return value

    def validate_highlights(self, value):
        if len([line for line in value.splitlines() if line.strip()]) > 5:
            raise serializers.ValidationError('Use at most five highlights, one per line.')
        return value


class PublicIdentityMediaSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=['logo', 'portrait'])
    url = serializers.URLField()
    alt = serializers.CharField()
    width = serializers.IntegerField()
    height = serializers.IntegerField()


class PublicContactSerializer(serializers.Serializer):
    email = serializers.EmailField(allow_blank=True)
    whatsapp = serializers.CharField(allow_blank=True)
    location = serializers.CharField(allow_blank=True)


class PublicEnquiryTypeSerializer(serializers.Serializer):
    value = serializers.CharField()
    label = serializers.CharField()


class PublicSiteIdentitySerializer(serializers.Serializer):
    slug = serializers.SlugField()
    display_name = serializers.CharField()
    headline = serializers.CharField(allow_blank=True)
    show_social_links = serializers.BooleanField()
    show_resume = serializers.BooleanField()
    media = PublicIdentityMediaSerializer(many=True)
    navigation = serializers.ListField(child=serializers.ChoiceField(
        choices=['about', 'experience', 'education', 'skills', 'certifications', 'resume', 'work',
                 'insights', 'gallery', 'contact', 'initiatives', 'teaching', 'speaking', 'media',
                 'influences', 'services', 'now', 'uses', 'press', 'library']))
    social_links = PublicSocialLinkSerializer(many=True)
    contact = PublicContactSerializer()
    enquiry_types = PublicEnquiryTypeSerializer(many=True)
    # Phase R4: header and footer (menu groups, button, availability, footer settings). Shape: core/chrome.public_chrome.
    chrome = serializers.JSONField()
    # Phase R6: wording overrides {key: text}; keys from core/site_text.KEYS.
    copy = serializers.DictField(child=serializers.CharField())
    # Phase R10: optional sections switched on (testimonials, service_pricing, links_page).
    features = serializers.DictField(child=serializers.BooleanField())
