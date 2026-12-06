"""Phase 5b: initiatives gain a stage (active, experiment, future), default active.

Existing initiatives all become 'active'. The data step prints every title so the owner can correct stages
in Studio. Nothing is deleted, so no pending trigger events are created.
"""
from django.db import migrations, models


def print_initiatives(apps, schema_editor):
    Initiative = apps.get_model('core', 'Initiative')
    rows = list(Initiative._base_manager.order_by('id').values_list('id', 'title', 'slug'))
    print(f'\n[0033] initiatives given stage "active" by default: {len(rows)}')
    for pk, title, slug in rows:
        print(f'[0033]   #{pk} {title!r} ({slug}): stage = active; correct it in Studio if needed')


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0032_gallery_taxonomy_schema'),
    ]

    operations = [
        migrations.AddField(
            model_name='initiative',
            name='stage',
            field=models.CharField(choices=[('active', 'Active'), ('experiment', 'Experiment'), ('future', 'Future')], default='active', max_length=12),
        ),
        migrations.RunPython(print_initiatives, migrations.RunPython.noop),
    ]
