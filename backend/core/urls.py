from django.urls import include, path
from drf_spectacular.views import SpectacularJSONAPIView

from .views import LiveView, ReadyView
from .auth_views import LoginView, LogoutView, MeView, RefreshView, RevokeAllView
from .content_views import ProfileAdminView, ProfileDetail, ProfileList, PublicSiteIdentityView
from .media_views import MediaDetailView, MediaListView

public_patterns = ([
    path('profiles', ProfileList.as_view(), name='profile-list'),
    path('profiles/<slug:slug>', ProfileDetail.as_view(), name='profile-detail'),
    path('site-settings/<slug:slug>', PublicSiteIdentityView.as_view(), name='site-identity'),
], 'public')
admin_patterns = ([
    path('auth/login', LoginView.as_view(), name='login'),
    path('auth/refresh', RefreshView.as_view(), name='refresh'),
    path('auth/logout', LogoutView.as_view(), name='logout'),
    path('auth/me', MeView.as_view(), name='me'),
    path('auth/revoke-all', RevokeAllView.as_view(), name='revoke-all'),
    path('profiles/<int:pk>', ProfileAdminView.as_view(), name='profile-admin'),
    path('media', MediaListView.as_view(), name='media-list'),
    path('media/<int:pk>', MediaDetailView.as_view(), name='media-detail'),
], 'api_admin')

urlpatterns = [
    path('health/live', LiveView.as_view(), name='health-live'),
    path('health/ready', ReadyView.as_view(), name='health-ready'),
    path('schema', SpectacularJSONAPIView.as_view(authentication_classes=[], permission_classes=[]), name='schema'),
    path('public/', include(public_patterns, namespace='public')),
    path('admin/', include(admin_patterns, namespace='api_admin')),
]
