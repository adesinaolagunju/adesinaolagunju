from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector
from django.db import migrations


INDEXES = (
    ('SiteProfile', 'srch_profile_gin', ('display_name',), ('headline', 'bio')),
    ('IdentitySection', 'srch_identity_gin', ('title',), ('body',)),
    ('Article', 'srch_article_gin', ('title',), ('subtitle', 'excerpt', 'plain_text')),
    ('Project', 'srch_project_gin', ('title',), ('summary', 'problem', 'solution', 'architecture', 'outcomes', 'lessons')),
    ('GalleryEntry', 'srch_gallery_gin', ('title',), ('caption', 'story', 'alt')),
    ('Credential', 'srch_credential_gin', ('title',), ('description', 'issuer_name')),
    ('Initiative', 'srch_initiative_gin', ('title',), ('description',)),
)


def indexes(apps, schema_editor, remove=False):
    if schema_editor.connection.vendor != 'postgresql':
        return
    for model_name, name, title, body in INDEXES:
        model = apps.get_model('core', model_name)
        index = GinIndex(SearchVector(*title, config='english', weight='A')
                         + SearchVector(*body, config='english', weight='B'), name=name)
        if remove:
            schema_editor.remove_index(model, index)
        else:
            schema_editor.add_index(model, index)


def forwards(apps, schema_editor):
    indexes(apps, schema_editor)


def backwards(apps, schema_editor):
    indexes(apps, schema_editor, remove=True)


class Migration(migrations.Migration):
    dependencies = [('core', '0020_phase20f_privacy_retention')]
    operations = [migrations.RunPython(forwards, backwards)]
