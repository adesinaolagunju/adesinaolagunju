"""Phase 3: data migration 0029 and the read-only report_visibility_migration command.

These tests migrate the test database backwards to 0028, build fixture rows with the old schema,
run the report (which must write nothing), migrate forwards to 0029 and check each data step,
then migrate back. The database is migrated to the latest state again in tearDown.
"""
from datetime import timedelta
from io import StringIO

from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone

OLD = [('core', '0028_remove_newsletter_feature')]
NEW = [('core', '0029_simplify_publishing')]


class VisibilityMigrationTests(TransactionTestCase):
    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(executor.loader.graph.leaf_nodes())

    def migrate(self, target):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(target)
        return executor.loader.project_state(target).apps

    def test_data_steps_report_write_nothing_and_migrate_both_ways(self):
        apps = self.migrate(OLD)
        now = timezone.now()
        owner = apps.get_model('auth', 'User')._base_manager.create(username='migration-owner', is_superuser=True)
        profile_model = apps.get_model('core', 'SiteProfile')
        profile = profile_model._base_manager.create(owner=owner, slug='migrated', display_name='Migrated', status='published',
                                               approved=True, publish_at=now - timedelta(days=5))
        settings_model = apps.get_model('core', 'SiteSettings')
        settings_model._base_manager.create(owner=owner, profile=profile, status='draft', approved=False)
        article_model = apps.get_model('core', 'Article')
        category = apps.get_model('core', 'Category')._base_manager.create(owner=owner, profile=profile, slug='general', name='General')
        unapproved = article_model._base_manager.create(owner=owner, author=owner, category=category, profile=profile, slug='unapproved', title='Unapproved',
                                                  status='published', approved=False, publish_at=now - timedelta(days=1))
        no_time = article_model._base_manager.create(owner=owner, author=owner, category=category, profile=profile, slug='no-time', title='No time',
                                               status='published', approved=True, publish_at=None)
        due = article_model._base_manager.create(owner=owner, author=owner, category=category, profile=profile, slug='due', title='Due',
                                           status='published', approved=True, publish_at=now - timedelta(days=1))
        asset_model = apps.get_model('core', 'MediaAsset')
        asset = asset_model._base_manager.create(owner=owner, public_id='personal-brand/media/' + 'a' * 32, width=1, height=1,
                                           format='jpg', size=1, alt='x', checksum='g' * 64, visibility='public',
                                           upload_status='ready', resource_type='image')
        gallery_model = apps.get_model('core', 'GalleryEntry')
        no_consent = gallery_model._base_manager.create(owner=owner, profile=profile, asset=asset, slug='no-consent',
                                                  title='No consent', alt='x', status='published', approved=True,
                                                  consent=False)

        # The report runs against the old schema and must not change anything.
        before = list(article_model._base_manager.order_by('pk').values_list('pk', 'status', 'publish_at'))
        out = StringIO()
        call_command('report_visibility_migration', stdout=out)
        text = out.getvalue()
        self.assertIn('(a) published but not approved', text)
        self.assertIn(f'id={unapproved.pk}', text)
        self.assertIn(f'id={no_time.pk}', text)
        self.assertIn(f'id={no_consent.pk}', text)
        self.assertIn('Nothing was written', text)
        self.assertEqual(before, list(article_model._base_manager.order_by('pk').values_list('pk', 'status', 'publish_at')))

        # Forward: (a) and (a2) demote; (b) stamps publish_at from updated_at; then columns are dropped.
        new_apps = self.migrate(NEW)
        article_new = new_apps.get_model('core', 'Article')
        self.assertEqual(article_new._base_manager.get(pk=unapproved.pk).status, 'draft')
        stamped = article_new._base_manager.get(pk=no_time.pk)
        self.assertEqual(stamped.status, 'published')
        self.assertIsNotNone(stamped.publish_at)
        self.assertEqual(article_new._base_manager.get(pk=due.pk).publish_at, due.publish_at)
        self.assertEqual(new_apps.get_model('core', 'GalleryEntry')._base_manager.get(pk=no_consent.pk).status, 'draft')
        self.assertEqual(new_apps.get_model('core', 'SiteProfile')._base_manager.get(pk=profile.pk).status, 'published')
        columns = {c.name for c in connection.introspection.get_table_description(connection.cursor(), 'core_article')}
        self.assertNotIn('approved', columns)
        self.assertNotIn('core_publicationinvalidationevent', connection.introspection.table_names())

        # After migration the report says so and still writes nothing.
        out = StringIO()
        call_command('report_visibility_migration', stdout=out)
        self.assertIn('Nothing to report', out.getvalue())

        # Backward: approved returns, and published rows are restored as approved.
        back = self.migrate(OLD)
        restored = back.get_model('core', 'Article')._base_manager.get(pk=due.pk)
        self.assertTrue(restored.approved)
        self.assertEqual(back.get_model('core', 'Article')._base_manager.get(pk=unapproved.pk).status, 'draft')
