"""Phase R12: quality gates that span the backend and the e2e fixture."""
import json
from pathlib import Path

from django.test import SimpleTestCase

from core import theme
from core.management.commands.export_theme_presets import presets_payload

FIXTURE_FILE = Path(__file__).resolve().parents[2] / 'frontend' / 'tests' / 'e2e' / 'theme-presets.json'


class ThemePresetFixtureTests(SimpleTestCase):
    def test_the_e2e_fixture_uses_the_tokens_the_backend_builds(self):
        self.assertTrue(FIXTURE_FILE.exists(), FIXTURE_FILE)
        self.assertEqual(json.loads(FIXTURE_FILE.read_text()), presets_payload(),
                         'Regenerate: python manage.py export_theme_presets > ../frontend/tests/e2e/theme-presets.json')

    def test_every_preset_passes_every_contrast_rule_in_light_and_dark(self):
        for key, preset in theme.PRESETS.items():
            values = {'preset': key, **preset['base'], **preset['fonts'], 'dark_overrides': {}, 'allow_dark_mode': True}
            built = theme.build(values)
            for mode in ('light', 'dark'):
                failing = [row for row in built['report'][mode] if not row['ok']]
                with self.subTest(preset=key, mode=mode):
                    self.assertEqual(failing, [])

    def test_custom_colours_stay_readable_on_tinted_bands(self):
        # Bright and pale accents the owner might pick; the engine adjusts links and secondary text for every band.
        for accent in ('#FF7A00', '#00C2FF', '#7CFC00', '#FFD400', '#B000FF', '#808080'):
            values = {**theme.default_values(), 'preset': 'custom', 'accent': accent}
            built = theme.build(values)
            for mode in ('light', 'dark'):
                rows = {row['pair']: row for row in built['report'][mode]}
                with self.subTest(accent=accent, mode=mode):
                    self.assertTrue(rows['link/surface_muted']['ok'] and rows['muted/surface_muted']['ok'], rows)
                    self.assertEqual([row for row in built['report'][mode] if not row['ok']], [])
