"""A case study has one or more categories, and categories are skill groups.

Each case study's old category name is matched to a skill group of the same profile (case ignored); a name with no
group becomes a new, published group. The link is copied before the text field is removed. No automatic reverse of
the data step.
"""
from django.db import migrations, models
from django.utils import timezone
from django.utils.text import slugify


def link_categories(apps, schema_editor):
    Project = apps.get_model('core', 'Project')
    SkillGroup = apps.get_model('core', 'SkillGroup')
    now = timezone.now()
    for project in Project.objects.all().order_by('id'):
        name = ' '.join((project.category or '').split())[:160]
        if not name:
            continue
        group = SkillGroup.objects.filter(profile_id=project.profile_id, name__iexact=name).order_by('id').first()
        if group is None:
            base = slugify(name)[:110] or 'category'
            slug, n = base, 2
            while SkillGroup.objects.filter(profile_id=project.profile_id, slug=slug).exists():
                slug, n = f'{base}-{n}', n + 1
            group = SkillGroup.objects.create(
                profile_id=project.profile_id, owner_id=project.owner_id, name=name, slug=slug,
                position=SkillGroup.objects.filter(profile_id=project.profile_id).count(),
                status='published', publish_at=now)
        project.categories.add(group)


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0039_technologies_are_skills'),
    ]

    operations = [
        migrations.AddField(
            model_name='project',
            name='categories',
            field=models.ManyToManyField(blank=True, related_name='case_studies', to='core.skillgroup'),
        ),
        migrations.RunPython(link_categories, migrations.RunPython.noop),
        migrations.RemoveField(model_name='project', name='category'),
    ]
