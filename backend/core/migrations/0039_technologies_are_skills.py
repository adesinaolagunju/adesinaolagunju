"""Technologies become skills: one list for the whole site.

1. Case studies and services link to skills.
2. Data: every technology (and every line of a service's old "technologies" text) is matched to a skill of the same
   profile by name, ignoring case; a name with no skill becomes a new skill in a "Technologies" group. The links are
   copied. Skills and skill groups are published: the Studio has no publish step for them, so drafts never showed.
3. The technology table and the service text field are removed.

Nothing is deleted before it has been copied. The data step cannot be reversed automatically.
"""
from django.db import migrations, models
from django.utils import timezone
from django.utils.text import slugify


def _free_slug(model, profile_id, base):
    base = (slugify(base)[:110] or 'skill')
    slug, n = base, 2
    while model.objects.filter(profile_id=profile_id, slug=slug).exists():
        slug, n = f'{base}-{n}', n + 1
    return slug


def move_to_skills(apps, schema_editor):
    Skill = apps.get_model('core', 'Skill')
    SkillGroup = apps.get_model('core', 'SkillGroup')
    Technology = apps.get_model('core', 'Technology')
    Project = apps.get_model('core', 'Project')
    Service = apps.get_model('core', 'Service')
    now = timezone.now()
    groups = {}

    def skill_for(profile_id, owner_id, name):
        name = ' '.join(name.split())[:160]
        found = Skill.objects.filter(profile_id=profile_id, name__iexact=name).order_by('id').first()
        if found:
            return found
        group = groups.get(profile_id)
        if group is None:
            group = SkillGroup.objects.filter(profile_id=profile_id, name__iexact='Technologies').order_by('id').first()
            if group is None:
                group = SkillGroup.objects.create(
                    profile_id=profile_id, owner_id=owner_id, name='Technologies',
                    slug=_free_slug(SkillGroup, profile_id, 'technologies'),
                    position=SkillGroup.objects.filter(profile_id=profile_id).count(),
                    status='published', publish_at=now)
            groups[profile_id] = group
        return Skill.objects.create(
            profile_id=profile_id, owner_id=owner_id, group=group, name=name,
            slug=_free_slug(Skill, profile_id, name),
            position=Skill.objects.filter(profile_id=profile_id).count(), status='published', publish_at=now)

    by_technology = {}
    for technology in Technology.objects.all().order_by('id'):
        by_technology[technology.pk] = skill_for(technology.profile_id, technology.owner_id, technology.name)
    for project in Project.objects.all():
        ids = [by_technology[t.pk].pk for t in project.technologies.all() if t.pk in by_technology]
        if ids:
            project.skills.add(*ids)

    for service in Service.objects.all():
        names = [line.strip() for line in (service.technologies or '').splitlines() if line.strip()][:50]
        if names:
            service.skills.add(*[skill_for(service.profile_id, service.owner_id, name).pk for name in names])

    # Published from now on; the time is kept where one was already set.
    for model in (SkillGroup, Skill):
        model.objects.filter(status='draft', publish_at__isnull=True).update(status='published', publish_at=now)
        model.objects.filter(status='draft').update(status='published')


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0038_profile_home_fields'),
    ]

    operations = [
        migrations.AddField(
            model_name='project',
            name='skills',
            field=models.ManyToManyField(blank=True, related_name='projects', to='core.skill'),
        ),
        migrations.AddField(
            model_name='service',
            name='skills',
            field=models.ManyToManyField(blank=True, related_name='services', to='core.skill'),
        ),
        migrations.RunPython(move_to_skills, migrations.RunPython.noop),
        migrations.RemoveField(model_name='project', name='technologies'),
        migrations.RemoveField(model_name='service', name='technologies'),
        migrations.DeleteModel(name='Technology'),
    ]
