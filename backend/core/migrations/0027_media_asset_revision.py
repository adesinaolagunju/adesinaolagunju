from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0026_contact_social'),
    ]

    operations = [
        migrations.AddField(
            model_name='mediaasset',
            name='revision',
            field=models.PositiveIntegerField(default=1),
        ),
    ]
