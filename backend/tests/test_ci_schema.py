"""Phase 29 migration, schema and OpenAPI consistency regressions."""
import json
from io import StringIO

from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.db import IntegrityError, connection, transaction
from django.db.migrations.loader import MigrationLoader
from django.test import TestCase, override_settings


@override_settings(ALLOWED_HOSTS=['testserver'])
class MigrationConsistencyTests(TestCase):
    def test_no_missing_migrations(self):
        output = StringIO()
        call_command('makemigrations', '--check', '--dry-run', verbosity=0, stdout=output)
        self.assertEqual(output.getvalue().strip(), '')

    def test_migration_history_is_consistent(self):
        loader = MigrationLoader(None, ignore_no_migrations=True)
        loader.check_consistent_history(connection)

    def test_all_core_models_have_applied_tables_and_columns(self):
        tables = set(connection.introspection.table_names())
        core_models = [model for model in apps.get_models() if model._meta.app_label == 'core']
        self.assertGreaterEqual(len(core_models), 40)  # Technology removed
        for model in core_models:
            with self.subTest(model=model.__name__):
                self.assertIn(model._meta.db_table, tables)
                columns = {column.name for column in connection.introspection.get_table_description(
                    connection.cursor(), model._meta.db_table)}
                for field in model._meta.concrete_fields:
                    self.assertIn(field.column, columns)

    def test_unique_slug_constraint_is_enforced(self):
        owner = get_user_model().objects.create_superuser(username='schema-owner', password='fixture')
        values = {'owner': owner, 'slug': 'duplicate-slug', 'display_name': 'Fixture'}
        from core.models import SiteProfile
        SiteProfile.objects.create(**values)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                SiteProfile.objects.create(**values)


@override_settings(ALLOWED_HOSTS=['testserver'])
class OpenAPISchemaTests(TestCase):
    def test_spectacular_validation_and_public_schema_boundary(self):
        output = StringIO()
        call_command('spectacular', '--validate', '--format', 'openapi-json',
                     stdout=output, stderr=StringIO())
        schema = json.loads(output.getvalue())
        self.assertEqual(schema['info']['title'], 'Personal Brand API')
        for path in (
            '/api/v1/public/articles/index',
            '/api/v1/public/articles',
            '/api/v1/public/gallery/albums',
            '/api/v1/public/gallery',
            '/api/v1/public/portfolio',
            '/api/v1/public/contact',
        ):
            with self.subTest(path=path):
                self.assertIn(path, schema['paths'])
        for path in schema['paths']:
            with self.subTest(path=path):
                self.assertNotIn('/admin/', path)
                self.assertNotIn('/auth/', path)
        self.assertFalse(any('AdminSession' in name 
                             for name in schema.get('components', {}).get('schemas', {})))
