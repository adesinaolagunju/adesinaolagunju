import json
import tempfile
from io import StringIO
from pathlib import Path

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import SimpleTestCase


class ImportManifestTests(SimpleTestCase):
    def test_repeated_runs_are_identical_and_do_not_disclose_candidate_content(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'fixture.json'
            path.write_text(json.dumps([{'slug': 'fixture', 'title': 'Sensitive fixture title'},
                                        {'slug': 'fixture', 'title': 'Another title'}]), encoding='utf-8')
            first, second = StringIO(), StringIO()
            call_command('review_import_manifest', file=str(path), source_ref='fixture source', stdout=first)
            call_command('review_import_manifest', file=str(path), source_ref='fixture source', stdout=second)
            self.assertEqual(first.getvalue(), second.getvalue())
            manifest = json.loads(first.getvalue())
            self.assertEqual(len(manifest['candidates']), 2)
            self.assertIn('duplicate identifier in source', manifest['candidates'][1]['warnings'])
            self.assertNotIn('Sensitive fixture title', first.getvalue())

    def test_invalid_candidate_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'fixture.json'
            path.write_text('[{"title": "fixture", "slug": "../private"}]', encoding='utf-8')
            with self.assertRaises(CommandError):
                call_command('review_import_manifest', file=str(path), source_ref='fixture', stdout=StringIO())
