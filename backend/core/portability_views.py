"""Phase R11 part 1: Studio › Settings › Import & export.

- ``POST /api/v1/admin/import/preview`` (multipart: ``profile``, ``file``): reads a JSON Resume file or a LinkedIn
  export and returns the items found, each marked new, duplicate or with a problem. Writes nothing.
- ``POST /api/v1/admin/import/apply`` (JSON: ``profile``, ``items``): creates the chosen items as drafts, all or
  nothing, after checking each one again.
- ``GET  /api/v1/admin/export?profile=&messages=1``: everything, as one JSON file.
- ``GET  /api/v1/admin/export/json-resume?profile=``: the public résumé as JSON Resume.

All owner-only (``ProtectedView``), never cached, and excluded from the public schema.
"""
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from .auth_views import ProtectedView
from .career_tools_views import _private, _profile
from .models import ContentAudit
from .portability import MAX_FILE_BYTES, MAX_ITEMS, ApplyError, ImportFileError, apply_items, export_everything, export_json_resume, preview, read_file


def _problem(message):
    """A 400 whose message is shown to the owner. These messages are written in core/portability.py (what is wrong
    with the file or which item failed), so they skip the generic handler that hides unknown messages."""
    return _private({'error': message}, status=400)


@extend_schema(exclude=True)
class ImportPreviewView(ProtectedView):
    parser_classes = [MultiPartParser]

    def post(self, request):
        profile = _profile(request.data.get('profile'))
        upload = request.FILES.get('file')
        if not upload:
            return _problem('Choose a file to import.')
        if upload.size > MAX_FILE_BYTES:
            return _problem('The file is larger than 8 MB.')
        try:
            source, raw_items = read_file(upload.name, upload.read(MAX_FILE_BYTES + 1))
            items = preview(profile, raw_items)
        except ImportFileError as exc:
            return _problem(str(exc))
        return _private({'source': source, 'items': items})


class ApplyInputSerializer(serializers.Serializer):
    profile = serializers.IntegerField(min_value=1)
    items = serializers.ListField(child=serializers.DictField(), allow_empty=False, max_length=MAX_ITEMS)


@extend_schema(exclude=True)
class ImportApplyView(ProtectedView):
    parser_classes = [JSONParser]

    @transaction.atomic
    def post(self, request):
        values = ApplyInputSerializer(data=request.data)
        values.is_valid(raise_exception=True)
        profile = _profile(values.validated_data['profile'])
        try:
            result = apply_items(actor=request.user, profile=profile, items=values.validated_data['items'])
        except ApplyError as exc:
            transaction.set_rollback(True)
            return _problem(str(exc))
        ContentAudit.objects.create(actor=request.user, profile=profile, event='imported', revision=profile.revision,
                                    entity_type='siteprofile', entity_id=profile.pk)
        return _private(result, status=201)


def _download(data, name):
    response = _private(data)
    response['Content-Disposition'] = f'attachment; filename="{name}"'
    return response


@extend_schema(exclude=True)
class ExportView(ProtectedView):
    def get(self, request):
        profile = _profile(request.query_params.get('profile'))
        include = request.query_params.get('messages') == '1'
        stamp = timezone.localdate().isoformat()
        return _download(export_everything(profile, include_messages=include), f'{profile.slug}-site-export-{stamp}.json')


@extend_schema(exclude=True)
class ExportJsonResumeView(ProtectedView):
    def get(self, request):
        profile = _profile(request.query_params.get('profile'))
        return _download(export_json_resume(profile, site_url=getattr(settings, 'PUBLIC_SITE_URL', '') or ''), f'{profile.slug}-resume.json')
