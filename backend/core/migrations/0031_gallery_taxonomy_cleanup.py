"""Phase 5a: remove gallery categories and tags; albums gain a description.

Data step first, printing exactly what is removed:
- gallery entries that pointed at a category are unlinked (the FK is PROTECT, so the rows must be cleared first);
- entry-tag links are removed with the tags;
- GalleryCategory and GalleryTag rows are deleted.
Then the schema changes. Reversing restores the tables and the columns, but not the deleted rows.
"""
from django.db import migrations, models


def remove_gallery_taxonomies(apps, schema_editor):
    GalleryEntry = apps.get_model('core', 'GalleryEntry')
    GalleryCategory = apps.get_model('core', 'GalleryCategory')
    GalleryTag = apps.get_model('core', 'GalleryTag')
    EntryTag = GalleryEntry.tags.through

    entries_with_category = GalleryEntry._base_manager.filter(category__isnull=False).count()
    GalleryEntry._base_manager.filter(category__isnull=False).update(category=None)
    category_rows = GalleryCategory._base_manager.count()
    tag_rows = GalleryTag._base_manager.count()
    entry_tag_links = EntryTag.objects.count()

    GalleryCategory._base_manager.all().delete()
    GalleryTag._base_manager.all().delete()

    print(f'\n[0031] gallery entries unlinked from a category: {entries_with_category}')
    print(f'[0031] gallery category rows deleted: {category_rows}')
    print(f'[0031] gallery tag rows deleted: {tag_rows}')
    print(f'[0031] entry-tag links deleted: {entry_tag_links}')


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0030_media_default_public'),
    ]

    operations = [
        migrations.RunPython(remove_gallery_taxonomies, migrations.RunPython.noop),
        migrations.RemoveField(model_name='galleryentry', name='category'),
        migrations.RemoveField(model_name='galleryentry', name='tags'),
        migrations.DeleteModel(name='GalleryCategory'),
        migrations.DeleteModel(name='GalleryTag'),
        migrations.AddField(
            model_name='album',
            name='description',
            field=models.TextField(blank=True),
        ),
    ]
