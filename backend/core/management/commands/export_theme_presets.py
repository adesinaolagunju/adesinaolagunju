"""Phase R12: print every theme preset with its built light and dark tokens as JSON.

The e2e fixture backend reads the output from ``frontend/tests/e2e/theme-presets.json``, so the browser checks
(axe in light and dark for every preset) test exactly the colours the real backend serves. A backend test fails when
the file is out of date. Regenerate with::

    python manage.py export_theme_presets > ../frontend/tests/e2e/theme-presets.json
"""
import json

from django.core.management.base import BaseCommand

from core import theme


def presets_payload():
    presets, tokens = [], {}
    for key, preset in theme.PRESETS.items():
        values = {'preset': key, **preset['base'], **preset['fonts'], 'dark_overrides': {}, 'allow_dark_mode': True}
        built = theme.build(values)
        presets.append({'key': key, 'name': preset['name'], 'description': preset['description'], 'values': values})
        tokens[key] = {'light': built['light'], 'dark': built['dark']}
    return {'presets': presets, 'tokens': tokens}


class Command(BaseCommand):
    help = 'Print the theme presets and their built tokens as JSON (for the e2e fixture).'

    def handle(self, *args, **options):
        self.stdout.write(json.dumps(presets_payload(), indent=1, sort_keys=True))
