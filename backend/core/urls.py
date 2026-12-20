from django.urls import include, path
from drf_spectacular.views import SpectacularJSONAPIView

from .views import LiveView, ReadyView
from .theme_views import PublicThemeView, ThemeAdminView, ThemePreviewView
from .chrome_views import SiteChromeAdminView
from .home_layout_views import HomeLayoutAdminView
from .site_text_views import PublicSitePageView, SitePagesAdminView, SiteTextAdminView
from .features_views import PublicExtrasView, PublicLibraryView, PublicLinksView, PublicSpeakingView, PublicTestimonialView, SiteFeaturesAdminView
from .auth_views import (LoginView, LogoutView, MeView, RefreshView, RevokeAllView, SecurityOverviewView,
                         SessionRevokeView, TwoFactorDisableView, TwoFactorEnableView,
                         TwoFactorRecoveryCodesView, TwoFactorSetupView)
from .content_views import ProfileAdminView, ProfileDetail, ProfileList, ProfilePublishTogetherView, ProfileReadinessView, PublicSiteIdentityView, SocialLinkAdminDetail, SocialLinkAdminList, StudioOverviewView, StudioProfilesView
from .media_views import MediaDetailView, MediaListView, MediaVisibilityView
from .home_views import PublicHomepageView
from .search_views import PublicSearchView
from .seo_views import PublicStructuredIdentityView
from .knowledge_views import PublicDiscoveryView
from .attention_views import AttentionView
from .dashboard_views import StudioDashboardView
from .contact_views import ContactSubmitView, ContactInboxView, ContactInboxDetailView, ContactRetryView
from .professional_views import PublicProfessionalList, ProfessionalAdminList, ProfessionalAdminDetail
from .influences_views import PublicInfluenceView, PublicServiceView, EditorialAdminList, EditorialAdminDetail, EnquiryTypeAdminList
from .gallery_views import (PublicAlbumDetailView, PublicAlbumListView, PublicGalleryView, PublicGalleryDetailView, GalleryAdminEntries, GalleryAdminEntry,
                            GalleryAdminTaxonomy, GalleryAdminTaxonomyDetail, GalleryAdminBatch)
from .identity_views import IdentityAdminDetail, IdentityAdminList, IdentityPortraitView, IdentityReorderView, IdentitySettingsView, PublicIdentityView
from .career_tools_views import CareerOrganizationMergeView, CareerUsageView
from .setup_views import SetupCheckView, SetupCompleteView, SetupStatusView
from .site_admin_views import PublicPrimaryProfileView, SiteAdminView, SiteDeliveryView, SitePrimaryProfileView, SiteProfileDeleteView
from .portability_views import ExportJsonResumeView, ExportView, ImportApplyView, ImportPreviewView
from .career_views import (CareerAdminDetail, CareerAdminList, CareerCredentialImportView, PublicCareerView,
                            PublicResumePdfView, PublicResumeView)
from .portfolio_views import (PortfolioAdminDetail, PortfolioAdminList, PortfolioAdminPreview,
                               PublicPortfolioView,
                               PublicProjectView)
from .article_views import (PublicArticleIndexView, PublicReadingListView,
                            PublicReadingDetailView, PublicReadingTopicView, PublicReadingTagView,
                            WritingArticleAutosaveView, WritingArticleDetail, WritingArticleDraftView,
                            WritingArticleList, WritingArticlePreview, WritingArticlePublishView,
                            WritingArticleRestoreView, WritingArticleRevisionListView, WritingCategoryDetail,
                            WritingCategoryList, WritingTagDetail, WritingTagList)

from .analytics_views import (AdminAuditListView, AnalyticsIngestView, AnalyticsOverviewView,
                              PrivacyAdminView, PublicPrivacyView)

public_patterns = ([
    path('primary-profile', PublicPrimaryProfileView.as_view(), name='primary-profile'),
    path('profiles', ProfileList.as_view(), name='profile-list'),
    path('profiles/<slug:slug>', ProfileDetail.as_view(), name='profile-detail'),
    path('site-settings/<slug:slug>', PublicSiteIdentityView.as_view(), name='site-identity'),
    path('theme/<slug:slug>', PublicThemeView.as_view(), name='theme'),
    path('pages/<slug:slug>/<str:kind>', PublicSitePageView.as_view(), name='site-page'),
    path('identity/<slug:slug>', PublicIdentityView.as_view(), name='identity'),
    path('career/<slug:slug>', PublicCareerView.as_view(), name='career'),
    path('resume/<slug:slug>', PublicResumeView.as_view(), name='resume'),
    path('resume/<slug:slug>/pdf', PublicResumePdfView.as_view(), name='resume-pdf'),
    path('portfolio', PublicPortfolioView.as_view(), name='portfolio'),
    path('portfolio/<slug:slug>', PublicProjectView.as_view(), name='portfolio-project'),
    path('articles', PublicReadingListView.as_view(), name='articles'),
    path('articles/index', PublicArticleIndexView.as_view(), name='articles-index'),
    path('articles/topic/<slug:slug>', PublicReadingTopicView.as_view(), name='articles-topic'),
    path('articles/tag/<slug:slug>', PublicReadingTagView.as_view(), name='articles-tag'),
    path('articles/<slug:slug>', PublicReadingDetailView.as_view(), name='articles-detail'),
    path('gallery', PublicGalleryView.as_view(), name='gallery'),
    path('gallery/albums', PublicAlbumListView.as_view(), name='gallery-albums'),
    path('gallery/albums/<slug:slug>', PublicAlbumDetailView.as_view(), name='gallery-album-detail'),
    path('gallery/<slug:slug>', PublicGalleryDetailView.as_view(), name='gallery-detail'),
    path('professional/<str:kind>', PublicProfessionalList.as_view(), name='professional-list'),
    path('influences', PublicInfluenceView.as_view(), name='influences'),
    path('services', PublicServiceView.as_view(), name='services'),
    path('testimonials', PublicTestimonialView.as_view(), name='testimonials'),
    path('extras', PublicExtrasView.as_view(), name='extras'),
    path('speaking/<slug:slug>', PublicSpeakingView.as_view(), name='speaking-page'),
    path('library/<slug:slug>', PublicLibraryView.as_view(), name='library-page'),
    path('links/<slug:slug>', PublicLinksView.as_view(), name='links'),
    path('homepage', PublicHomepageView.as_view(), name='homepage'),
    path('search', PublicSearchView.as_view(), name='search'),
    path('structured-identity/<slug:slug>', PublicStructuredIdentityView.as_view(), name='structured-identity'),
    path('discovery/<slug:slug>', PublicDiscoveryView.as_view(), name='discovery'),
    path('contact', ContactSubmitView.as_view(), name='contact'),
    path('analytics/event', AnalyticsIngestView.as_view(), name='analytics-event'),
    path('privacy', PublicPrivacyView.as_view(), name='privacy'),
], 'public')
admin_patterns = ([
    # Phase R11 part 3: the first-run setup wizard (internal; open only on a fresh database with SETUP_TOKEN set).
    path('setup/status', SetupStatusView.as_view(), name='setup-status'),
    path('setup/check', SetupCheckView.as_view(), name='setup-check'),
    path('setup/complete', SetupCompleteView.as_view(), name='setup-complete'),
    path('auth/login', LoginView.as_view(), name='login'),
    path('auth/refresh', RefreshView.as_view(), name='refresh'),
    path('auth/logout', LogoutView.as_view(), name='logout'),
    path('auth/me', MeView.as_view(), name='me'),
    path('auth/revoke-all', RevokeAllView.as_view(), name='revoke-all'),
    path('auth/security', SecurityOverviewView.as_view(), name='security-overview'),
    path('auth/sessions/revoke', SessionRevokeView.as_view(), name='session-revoke'),
    path('auth/two-factor/setup', TwoFactorSetupView.as_view(), name='two-factor-setup'),
    path('auth/two-factor/enable', TwoFactorEnableView.as_view(), name='two-factor-enable'),
    path('auth/two-factor/disable', TwoFactorDisableView.as_view(), name='two-factor-disable'),
    path('auth/two-factor/recovery-codes', TwoFactorRecoveryCodesView.as_view(), name='two-factor-recovery'),
    path('profiles/<int:pk>', ProfileAdminView.as_view(), name='profile-admin'),
    path('profiles/<int:pk>/readiness', ProfileReadinessView.as_view(), name='profile-readiness'),
    path('profiles/<int:pk>/publish-together', ProfilePublishTogetherView.as_view(), name='profile-publish-together'),
    path('profiles/<int:pk>/portrait', IdentityPortraitView.as_view(), name='profile-portrait'),
    path('profiles/<int:pk>/settings', IdentitySettingsView.as_view(), name='profile-settings'),
    path('profiles', StudioProfilesView.as_view(), name='studio-profiles'),
    path('overview', StudioOverviewView.as_view(), name='studio-overview'),
    path('dashboard', StudioDashboardView.as_view(), name='studio-dashboard'),
    path('analytics', AnalyticsOverviewView.as_view(), name='analytics-overview'),
    path('audit', AdminAuditListView.as_view(), name='admin-audit'),
    path('privacy', PrivacyAdminView.as_view(), name='privacy-admin'),
    path('identity', IdentityAdminList.as_view(), name='identity-list'),
    path('identity/reorder', IdentityReorderView.as_view(), name='identity-reorder'),
    path('identity/<int:pk>', IdentityAdminDetail.as_view(), name='identity-detail'),
    path('theme', ThemeAdminView.as_view(), name='theme-admin'),
    path('theme/preview', ThemePreviewView.as_view(), name='theme-preview'),
    path('site-chrome', SiteChromeAdminView.as_view(), name='site-chrome'),
    path('home-layout', HomeLayoutAdminView.as_view(), name='home-layout'),
    path('site-text', SiteTextAdminView.as_view(), name='site-text'),
    path('site-pages', SitePagesAdminView.as_view(), name='site-pages'),
    path('site-features', SiteFeaturesAdminView.as_view(), name='site-features'),
    path('social-links', SocialLinkAdminList.as_view(), name='social-link-list'),
    path('social-links/<int:pk>', SocialLinkAdminDetail.as_view(), name='social-link-detail'),
    path('media', MediaListView.as_view(), name='media-list'),
    path('media/<int:pk>', MediaDetailView.as_view(), name='media-detail'),
    path('media/<int:pk>/visibility', MediaVisibilityView.as_view(), name='media-visibility'),
    path('attention', AttentionView.as_view(), name='attention'),
    path('contact/messages', ContactInboxView.as_view(), name='contact-inbox'),
    path('contact/messages/<int:pk>', ContactInboxDetailView.as_view(), name='contact-message'),
    path('contact/messages/<int:pk>/retry', ContactRetryView.as_view(), name='contact-retry'),
    path('gallery/entries', GalleryAdminEntries.as_view(), name='gallery-entries'),
    path('gallery/entries/<int:pk>', GalleryAdminEntry.as_view(), name='gallery-entry'),
    path('gallery/<str:kind>', GalleryAdminTaxonomy.as_view(), name='gallery-taxonomy'),
    path('gallery/<str:kind>/<int:pk>', GalleryAdminTaxonomyDetail.as_view(), name='gallery-taxonomy-detail'),
    path('gallery/batch/<str:action>', GalleryAdminBatch.as_view(), name='gallery-batch'),
    path('professional/<str:kind>', ProfessionalAdminList.as_view(), name='professional-list'),
    path('professional/<str:kind>/<int:pk>', ProfessionalAdminDetail.as_view(), name='professional-detail'),
    path('editorial/enquiry-types', EnquiryTypeAdminList.as_view(), name='enquiry-types'),
    path('editorial/<str:kind>', EditorialAdminList.as_view(), name='editorial-list'),
    path('editorial/<str:kind>/<int:pk>', EditorialAdminDetail.as_view(), name='editorial-detail'),
    path('career/credentials/import', CareerCredentialImportView.as_view(), name='career-import'),
    # Phase R9 part 2: before the generic career routes, which would read these as resources.
    path('career/usage', CareerUsageView.as_view(), name='career-usage'),
    path('career/organizations/merge', CareerOrganizationMergeView.as_view(), name='career-organization-merge'),
    # Phase R11 part 2: Settings › Site.
    path('site', SiteAdminView.as_view(), name='site-admin'),
    path('site/delivery', SiteDeliveryView.as_view(), name='site-delivery'),
    path('site/profiles/<int:pk>', SiteProfileDeleteView.as_view(), name='site-profile-delete'),
    path('site/profiles/<int:pk>/primary', SitePrimaryProfileView.as_view(), name='site-profile-primary'),
    # Phase R11 part 1: Settings › Import & export.
    path('import/preview', ImportPreviewView.as_view(), name='import-preview'),
    path('import/apply', ImportApplyView.as_view(), name='import-apply'),
    path('export', ExportView.as_view(), name='export'),
    path('export/json-resume', ExportJsonResumeView.as_view(), name='export-json-resume'),
    path('career/<str:resource>', CareerAdminList.as_view(), name='career-list'),
    path('career/<str:resource>/<int:pk>', CareerAdminDetail.as_view(), name='career-detail'),
    path('portfolio/projects', PortfolioAdminList.as_view(), name='portfolio-list'),
    path('portfolio/projects/<int:pk>', PortfolioAdminDetail.as_view(), name='portfolio-detail'),
    path('portfolio/projects/<int:pk>/preview', PortfolioAdminPreview.as_view(), name='portfolio-preview'),
    path('writing/articles', WritingArticleList.as_view(), name='writing-article-list'),
    path('writing/articles/<int:pk>', WritingArticleDetail.as_view(), name='writing-article-detail'),
    path('writing/articles/<int:pk>/preview', WritingArticlePreview.as_view(), name='writing-article-preview'),
    path('writing/articles/<int:pk>/draft', WritingArticleDraftView.as_view(), name='writing-article-draft'),
    path('writing/articles/<int:pk>/publish', WritingArticlePublishView.as_view(), name='writing-article-publish'),
    path('writing/articles/<int:pk>/autosave', WritingArticleAutosaveView.as_view(), name='writing-article-autosave'),
    path('writing/articles/<int:pk>/revisions', WritingArticleRevisionListView.as_view(), name='writing-article-revisions'),
    path('writing/articles/<int:pk>/restore', WritingArticleRestoreView.as_view(), name='writing-article-restore'),
    path('writing/categories', WritingCategoryList.as_view(), name='writing-category-list'),
    path('writing/categories/<int:pk>', WritingCategoryDetail.as_view(), name='writing-category-detail'),
    path('writing/tags', WritingTagList.as_view(), name='writing-tag-list'),
    path('writing/tags/<int:pk>', WritingTagDetail.as_view(), name='writing-tag-detail'),
], 'api_admin')

urlpatterns = [
    path('health/live', LiveView.as_view(), name='health-live'),
    path('health/ready', ReadyView.as_view(), name='health-ready'),
    path('schema', SpectacularJSONAPIView.as_view(authentication_classes=[], permission_classes=[]), name='schema'),
    path('public/', include(public_patterns, namespace='public')),
    path('admin/', include(admin_patterns, namespace='api_admin')),
]
