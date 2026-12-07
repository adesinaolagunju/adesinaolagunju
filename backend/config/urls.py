from django.conf import settings
from django.contrib import admin
from django.urls import include, path

from core.views import robots, root

urlpatterns = [
    path('', root, name='root'),
    # The API host is not a search destination: every crawler is told to stay out (the site is the frontend).
    path('robots.txt', robots, name='robots'),
    path('api/v1/', include('core.urls')),
]

# The starter Django admin is not exposed in production.
if settings.DEBUG:
    urlpatterns.append(path('admin/', admin.site.urls))
