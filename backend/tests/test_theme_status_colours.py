"""Phase R3: status colours (danger, success, warning) are theme tokens, readable in light and dark mode."""
from django.test import SimpleTestCase

from core import theme as engine

STATUS = ('danger', 'success', 'warning')


def values_for(key, **changes):
    preset = engine.PRESETS[key]
    return {'preset': key, **preset['base'], **preset['fonts'], 'dark_overrides': {}, 'allow_dark_mode': True, **changes}


class StatusColourTests(SimpleTestCase):
    def test_every_preset_has_readable_status_colours_on_page_and_cards(self):
        for key in engine.PRESETS:
            built = engine.build(values_for(key))
            for mode in ('light', 'dark'):
                tokens = built[mode]
                for name in STATUS:
                    with self.subTest(preset=key, mode=mode, token=name):
                        self.assertRegex(tokens[name], engine.HEX)
                        self.assertGreaterEqual(engine.contrast(tokens[name], tokens['bg']), 4.5)
                        self.assertGreaterEqual(engine.contrast(tokens[name], tokens['surface']), 4.5)

    def test_status_colours_are_in_the_contrast_report(self):
        report = engine.build(values_for('original'))['report']
        for mode in ('light', 'dark'):
            pairs = {row['pair'] for row in report[mode]}
            self.assertTrue({'danger/surface', 'success/surface', 'warning/surface'} <= pairs, mode)

    def test_custom_colours_get_status_colours_adjusted_for_the_background(self):
        # A darker paper than any preset, and a dark-mode surface the owner chose: the seeds are shifted to stay readable.
        values = values_for('original', preset='custom', background='#E9E4D8', surface='#F4F1EA',
                            dark_overrides={'background': '#1A1A1A', 'surface': '#2B2B2B'})
        self.assertEqual(engine.validation_errors(values), {})
        built = engine.build(values)
        for mode in ('light', 'dark'):
            for name in STATUS:
                with self.subTest(mode=mode, token=name):
                    self.assertGreaterEqual(engine.contrast(built[mode][name], built[mode]['surface']), 4.5)
                    self.assertGreaterEqual(engine.contrast(built[mode][name], built[mode]['bg']), 4.5)

    def test_original_dark_status_colours_reuse_the_brand_greens_and_gold(self):
        dark = engine.dark_tokens(values_for('original'))
        self.assertEqual(dark['success'], dark['accent'])
        self.assertEqual(dark['warning'], dark['highlight'])
