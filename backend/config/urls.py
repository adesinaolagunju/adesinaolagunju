from django.conf import settings
from django.contrib import admin
from django.urls import include, path

from core.views import root

urlpatterns = [
    path('', root, name='root'),
    path('api/v1/', include('core.urls')),
]

# The starter Django admin is not exposed in production.
if settings.DEBUG:
    urlpatterns.append(path('admin/', admin.site.urls))
