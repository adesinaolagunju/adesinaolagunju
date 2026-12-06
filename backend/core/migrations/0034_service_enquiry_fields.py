"""Phase 5b: services gain deliverables, technologies, related projects and an enquiry type."""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0033_initiative_stage'),
    ]

    operations = [
        migrations.AddField(
            model_name='service',
            name='deliverables',
            field=models.TextField(blank=True, help_text='One deliverable per line.'),
        ),
        migrations.AddField(
            model_name='service',
            name='technologies',
            field=models.TextField(blank=True, help_text='One technology per line.'),
        ),
        migrations.AddField(
            model_name='service',
            name='related_projects',
            field=models.ManyToManyField(blank=True, related_name='services', to='core.project'),
        ),
        migrations.AddField(
            model_name='service',
            name='enquiry_type',
            field=models.CharField(choices=[('web_project', 'Web project'), ('mobile_app', 'Mobile app'), ('other', 'Other')], default='other', max_length=20),
        ),
    ]
