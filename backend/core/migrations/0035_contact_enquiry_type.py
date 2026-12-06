"""Phase 5b: contact messages record the enquiry type (default other)."""
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0034_service_enquiry_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='contactmessage',
            name='enquiry_type',
            field=models.CharField(choices=[('web_project', 'Web project'), ('mobile_app', 'Mobile app'), ('job', 'Job'), ('collaboration', 'Collaboration'), ('teaching_speaking', 'Teaching or speaking'), ('other', 'Other')], default='other', max_length=20),
        ),
    ]
