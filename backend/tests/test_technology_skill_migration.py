"""Migration 0039: technologies become skills, links are kept, skills are published."""
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone

OLD = [('core', '0038_profile_home_fields')]
NEW = [('core', '0039_technologies_are_skills')]


class TechnologySkillMigrationTests(TransactionTestCase):
    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(executor.loader.graph.leaf_nodes())

    def migrate(self, target):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(target)
        return executor.loader.project_state(target).apps

    def test_technologies_and_service_lines_become_published_skills(self):
        apps = self.migrate(OLD)
        now = timezone.now()
        owner = apps.get_model('auth', 'User')._base_manager.create(username='migration-owner', is_superuser=True)
        profile = apps.get_model('core', 'SiteProfile')._base_manager.create(
            owner=owner, slug='p', display_name='P', status='published', publish_at=now)
        SkillGroup = apps.get_model('core', 'SkillGroup')
        Skill = apps.get_model('core', 'Skill')
        group = SkillGroup._base_manager.create(owner=owner, profile=profile, name='Backend', slug='backend')
        django = Skill._base_manager.create(owner=owner, profile=profile, group=group, name='Django', slug='django')
        Technology = apps.get_model('core', 'Technology')
        tech_django = Technology._base_manager.create(owner=owner, profile=profile, name='django', slug='django-tech',
                                                      status='published', publish_at=now)
        tech_new = Technology._base_manager.create(owner=owner, profile=profile, name='Kubernetes', slug='kubernetes',
                                                   status='published', publish_at=now)
        project = apps.get_model('core', 'Project')._base_manager.create(
            owner=owner, profile=profile, title='Case', slug='case', category='Work', role='Dev')
        project.technologies.set([tech_django, tech_new])
        service = apps.get_model('core', 'Service')._base_manager.create(
            owner=owner, profile=profile, name='Build', slug='build', technologies='Django\nNext.js\n\n')

        apps = self.migrate(NEW)
        Skill = apps.get_model('core', 'Skill')
        SkillGroup = apps.get_model('core', 'SkillGroup')
        project = apps.get_model('core', 'Project')._base_manager.get(slug='case')
        service = apps.get_model('core', 'Service')._base_manager.get(slug='build')
        # "django" matched the existing skill (case ignored); the others became skills in a Technologies group.
        self.assertEqual(sorted(project.skills.values_list('name', flat=True)), ['Django', 'Kubernetes'])
        self.assertIn(django.pk, list(project.skills.values_list('pk', flat=True)))
        self.assertEqual(sorted(service.skills.values_list('name', flat=True)), ['Django', 'Next.js'])
        self.assertEqual(Skill._base_manager.filter(name__iexact='django').count(), 1)
        technologies = SkillGroup._base_manager.get(name='Technologies')
        self.assertEqual(sorted(Skill._base_manager.filter(group=technologies).values_list('name', flat=True)),
                         ['Kubernetes', 'Next.js'])
        # Every skill and group is published.
        self.assertFalse(Skill._base_manager.exclude(status='published').exists())
        self.assertFalse(SkillGroup._base_manager.exclude(status='published').exists())
        self.assertFalse(Skill._base_manager.filter(publish_at__isnull=True).exists())
        with connection.cursor() as cursor:
            self.assertNotIn('core_technology', connection.introspection.table_names(cursor))


class ProjectCategoryMigrationTests(TransactionTestCase):
    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(executor.loader.graph.leaf_nodes())

    def migrate(self, target):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(target)
        return executor.loader.project_state(target).apps

    def test_each_category_name_becomes_a_skill_group_link(self):
        apps = self.migrate([('core', '0039_technologies_are_skills')])
        now = timezone.now()
        owner = apps.get_model('auth', 'User')._base_manager.create(username='category-owner', is_superuser=True)
        profile = apps.get_model('core', 'SiteProfile')._base_manager.create(
            owner=owner, slug='p', display_name='P', status='published', publish_at=now)
        group = apps.get_model('core', 'SkillGroup')._base_manager.create(owner=owner, profile=profile, name='Web', slug='web')
        Project = apps.get_model('core', 'Project')
        Project._base_manager.create(owner=owner, profile=profile, title='A', slug='a', category='web', role='Dev')
        Project._base_manager.create(owner=owner, profile=profile, title='B', slug='b', category='Data science', role='Dev')

        apps = self.migrate([('core', '0040_project_categories')])
        Project = apps.get_model('core', 'Project')
        SkillGroup = apps.get_model('core', 'SkillGroup')
        self.assertEqual(list(Project._base_manager.get(slug='a').categories.values_list('pk', flat=True)), [group.pk])
        created = SkillGroup._base_manager.get(name='Data science')
        self.assertEqual(created.status, 'published')
        self.assertEqual(list(Project._base_manager.get(slug='b').categories.values_list('pk', flat=True)), [created.pk])
