"""Phase 5a, step 2 of 2: drop the gallery category and tag schema; albums gain a description.

Runs after 0031 has deleted the rows (separate transaction, see 0031).
"""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0031_gallery_taxonomy_cleanup'),
    ]

    operations = [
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
