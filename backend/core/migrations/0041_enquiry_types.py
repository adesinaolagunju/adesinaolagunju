"""Enquiry types become a table the owner can add to from the Studio.

The six types that were fixed in code are created with their old codes, so every stored service and contact message
keeps a valid type. Services and messages still store the code as text (now up to 60 characters). Reversing removes
the table; codes that are not one of the six are then outside the old fixed list.
"""

from django.db import migrations, models
import django.db.models.functions.text

BUILT_IN = [('web_project', 'Web project'), ('mobile_app', 'Mobile app'), ('job', 'Job'),
            ('collaboration', 'Collaboration'), ('teaching_speaking', 'Teaching or speaking'), ('other', 'Other')]


def seed(apps, schema_editor):
    EnquiryType = apps.get_model('core', 'EnquiryType')
    for code, label in BUILT_IN:
        EnquiryType.objects.get_or_create(code=code, defaults={'label': label})


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0040_project_categories'),
    ]

    operations = [
        migrations.CreateModel(
            name='EnquiryType',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('code', models.SlugField(max_length=60, unique=True)),
                ('label', models.CharField(max_length=80, unique=True)),
            ],
            options={
                'ordering': [django.db.models.functions.text.Lower('label'), 'id'],
            },
        ),
        migrations.AlterField(
            model_name='contactmessage',
            name='enquiry_type',
            field=models.CharField(default='other', max_length=60),
        ),
        migrations.AlterField(
            model_name='service',
            name='enquiry_type',
            field=models.CharField(default='other', max_length=60),
        ),
        migrations.RunPython(seed, migrations.RunPython.noop),
    ]
