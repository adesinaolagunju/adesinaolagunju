"""Site theme: presets, the full colour token set for light and dark mode, and the contrast validator (phase R1).

The owner picks six base colours (or a preset) in the Studio. Everything else (link, hover, muted text, hairlines,
form borders, the whole dark palette) is derived here, so the Studio, the public site and the validator share one
implementation. Only allow-listed keys and ``#RRGGBB`` values are ever produced, so the CSS the frontend writes from
these tokens cannot carry anything else.
"""
import colorsys
import re

HEX = re.compile(r'^#[0-9A-Fa-f]{6}$')

BASE_KEYS = ('primary', 'accent', 'highlight', 'background', 'surface', 'text')
DARK_OVERRIDE_KEYS = ('background', 'surface', 'text', 'accent')
TOKEN_KEYS = ('primary', 'on_primary', 'heading', 'accent', 'accent_hover', 'on_accent', 'link', 'highlight', 'on_highlight',
              'bg', 'surface', 'surface_muted', 'text', 'muted', 'line', 'border', 'focus',
              # Phase R3: status colours for messages and badges (error, done, needs attention). Text-safe on the
              # page background and on cards in both modes.
              'danger', 'success', 'warning')

# Starting hues for the status colours; each is darkened (light mode) or lightened (dark mode) until readable.
STATUS_SEEDS = {
    'light': {'danger': '#B42318', 'success': '#1F7A45', 'warning': '#8A5D10'},
    'dark': {'danger': '#F28B82', 'success': '#5BC98F', 'warning': '#E8B65C'},
}

# Fonts the frontend declares with next/font. Keys only; the frontend maps them to its CSS variables.
FONTS = {
    'montserrat': 'Montserrat', 'inter': 'Inter', 'playfair': 'Playfair Display', 'sora': 'Sora',
    'dm_sans': 'DM Sans', 'fraunces': 'Fraunces', 'lora': 'Lora', 'space_grotesk': 'Space Grotesk',
}

# (foreground, background, minimum ratio, what it is for). Checked in light and dark mode.
CONTRAST_RULES = (
    ('text', 'bg', 4.5, 'Body text on the page background'),
    ('text', 'surface', 4.5, 'Body text on cards'),
    ('muted', 'bg', 4.5, 'Secondary text on the page background'),
    ('muted', 'surface', 4.5, 'Secondary text on cards'),
    ('heading', 'bg', 4.5, 'Headings on the page background'),
    ('link', 'bg', 4.5, 'Links on the page background'),
    ('link', 'surface', 4.5, 'Links on cards'),
    # Phase R12: tinted bands (breadcrumbs, page heroes, labels, image placeholders) use surface_muted. axe found links
    # at 4.0:1 there in dark mode for three presets.
    ('link', 'surface_muted', 4.5, 'Links and labels on tinted bands'),
    ('muted', 'surface_muted', 4.5, 'Secondary text on tinted bands'),
    ('on_accent', 'accent', 4.5, 'Button text on the accent colour'),
    ('on_primary', 'primary', 4.5, 'Text on the hero and footer colour'),
    ('highlight', 'primary', 3.0, 'Highlight colour on the hero and footer colour'),
    ('on_highlight', 'highlight', 4.5, 'Text on highlight-coloured buttons'),
    ('border', 'bg', 3.0, 'Form field borders'),
    ('focus', 'bg', 3.0, 'Keyboard focus ring'),
    ('danger', 'surface', 4.5, 'Error messages'),
    ('success', 'surface', 4.5, 'Success messages'),
    ('warning', 'surface', 4.5, 'Warnings'),
)

PRESETS = {
    'original': {
        'name': 'Original',
        'description': 'Navy, green and gold with Montserrat, Inter and Playfair Display. The site as launched.',
        'base': {'primary': '#14213D', 'accent': '#167D4B', 'highlight': '#E5B45A', 'background': '#FAFAF7',
                 'surface': '#FFFFFF', 'text': '#252A32'},
        'fonts': {'heading_font': 'montserrat', 'body_font': 'inter', 'reading_font': 'playfair'},
        # The exact launch values, used while the base colours are unchanged, so choosing "Original" keeps the site
        # identical to its hand-written stylesheet.
        'light': {'primary': '#14213D', 'on_primary': '#FAFAF7', 'heading': '#14213D', 'accent': '#167D4B',
                  'accent_hover': '#11663D', 'on_accent': '#FAFAF7', 'link': '#167D4B', 'highlight': '#E5B45A',
                  'on_highlight': '#14213D', 'bg': '#FAFAF7', 'surface': '#FFFFFF', 'surface_muted': '#F3F2EC', 'text': '#252A32',
                  'muted': '#5B616B', 'line': '#E3E1D9', 'border': '#687585', 'focus': '#167D4B',
                  # The stylesheet's launch values for errors, success and warnings.
                  'danger': '#A12D2D', 'success': '#11663D', 'warning': '#8A5D10'},
        'dark': {'primary': '#0A101E', 'on_primary': '#FAFAF7', 'heading': '#FAFAF7', 'accent': '#4CC38A',
                 'accent_hover': '#6AD3A0', 'on_accent': '#0B1220', 'link': '#4CC38A', 'highlight': '#E5B45A',
                 'on_highlight': '#0A101E',
                 'bg': '#0E1628', 'surface': '#16213A', 'surface_muted': '#1C2944', 'text': '#E6E8EC',
                 'muted': '#A9B0BC', 'line': '#263453', 'border': '#7D8AA0', 'focus': '#4CC38A',
                 'danger': '#F28B82', 'success': '#4CC38A', 'warning': '#E5B45A'},
    },
    'terracotta': {
        'name': 'Terracotta',
        'description': 'Warm clay, sand and amber with Fraunces and DM Sans. Earthy and creative.',
        'base': {'primary': '#3B1F14', 'accent': '#A63D22', 'highlight': '#E9A23B', 'background': '#FBF6F0',
                 'surface': '#FFFFFF', 'text': '#2B211C'},
        'fonts': {'heading_font': 'fraunces', 'body_font': 'dm_sans', 'reading_font': 'lora'},
    },
    'ocean': {
        'name': 'Ocean',
        'description': 'Deep blue and teal with coral highlights, Sora and Inter. Calm and technical.',
        'base': {'primary': '#0B3954', 'accent': '#0A6E7C', 'highlight': '#FFB86B', 'background': '#F7FAFC',
                 'surface': '#FFFFFF', 'text': '#1E2A33'},
        'fonts': {'heading_font': 'sora', 'body_font': 'inter', 'reading_font': 'lora'},
    },
    'forest': {
        'name': 'Forest',
        'description': 'Forest green and old gold with Space Grotesk and DM Sans. Natural and grounded.',
        'base': {'primary': '#1F3D2B', 'accent': '#2E7148', 'highlight': '#C9A227', 'background': '#F7F8F3',
                 'surface': '#FFFFFF', 'text': '#1F2620'},
        'fonts': {'heading_font': 'space_grotesk', 'body_font': 'dm_sans', 'reading_font': 'fraunces'},
    },
}
DEFAULT_PRESET = 'original'


def default_values():
    preset = PRESETS[DEFAULT_PRESET]
    return {'preset': DEFAULT_PRESET, **preset['base'], **preset['fonts'], 'dark_overrides': {}, 'allow_dark_mode': True}


# --- colour maths -------------------------------------------------------------------------------------------------

def _rgb(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


def _hex(rgb):
    return '#' + ''.join(f'{round(max(0.0, min(1.0, channel)) * 255):02X}' for channel in rgb)


def luminance(value):
    def channel(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(c) for c in _rgb(value))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = luminance(a), luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def mix(a, b, amount):
    """``amount`` of ``b`` mixed into ``a`` (0 = a, 1 = b)."""
    ra, rb = _rgb(a), _rgb(b)
    return _hex(tuple(x + (y - x) * amount for x, y in zip(ra, rb)))


def _hls(value):
    return colorsys.rgb_to_hls(*_rgb(value))


def with_lightness(value, lightness, max_saturation=None):
    h, _l, s = _hls(value)
    if max_saturation is not None:
        s = min(s, max_saturation)
    return _hex(colorsys.hls_to_rgb(h, max(0.0, min(1.0, lightness)), s))


def shift_lightness(value, delta):
    h, l, s = _hls(value)
    return _hex(colorsys.hls_to_rgb(h, max(0.0, min(1.0, l + delta)), s))


def best_on(background, preferred=None):
    """Text colour for a background: ``preferred`` when it reaches 4.5:1, else white or near-black."""
    if preferred and contrast(preferred, background) >= 4.5:
        return preferred
    return '#FFFFFF' if contrast('#FFFFFF', background) >= contrast('#0B0F14', background) else '#0B0F14'


def ensure_contrast(value, against, ratio):
    """Darken (on a light background) or lighten (on a dark one) until ``ratio`` is met, keeping the hue."""
    if contrast(value, against) >= ratio:
        return value
    step = -0.01 if luminance(against) > 0.18 else 0.01
    candidate = value
    for _ in range(100):
        candidate = shift_lightness(candidate, step)
        if contrast(candidate, against) >= ratio:
            return candidate
    return candidate


def readable(value, backgrounds, ratio=4.5):
    """``value`` adjusted until it reaches ``ratio`` on every background (all light or all dark), keeping the hue.

    Two passes: lightening for the darkest background can lose a little contrast on another one.
    """
    for _ in range(2):
        for background in backgrounds:
            value = ensure_contrast(value, background, ratio)
    return value


# --- tokens -------------------------------------------------------------------------------------------------------

def status_tokens(mode, bg, surface):
    """Danger, success and warning text colours, readable (4.5:1) on both ``bg`` and ``surface``."""
    return {key: ensure_contrast(ensure_contrast(seed, bg, 4.5), surface, 4.5) for key, seed in STATUS_SEEDS[mode].items()}


def _preset_matches(values):
    preset = PRESETS.get(values.get('preset'))
    if not preset or 'light' not in preset:
        return None
    if any(values[key].upper() != preset['base'][key].upper() for key in BASE_KEYS):
        return None
    return preset


def light_tokens(values):
    preset = _preset_matches(values)
    if preset:
        return dict(preset['light'])
    primary, accent, highlight = values['primary'], values['accent'], values['highlight']
    bg, surface, text = values['background'], values['surface'], values['text']
    surface_muted = mix(bg, text, 0.04)
    link = readable(accent, (bg, surface, surface_muted))
    return {
        'primary': primary,
        'on_primary': best_on(primary, bg),
        'heading': primary if contrast(primary, bg) >= 4.5 else text,
        'accent': accent,
        'accent_hover': shift_lightness(accent, -0.07),
        'on_accent': best_on(accent, bg),
        'link': link,
        'highlight': highlight,
        'on_highlight': best_on(highlight, primary),
        'bg': bg,
        'surface': surface,
        'surface_muted': surface_muted,
        'text': text,
        'muted': readable(mix(text, bg, 0.3), (bg, surface, surface_muted)),
        'line': mix(bg, text, 0.12),
        'border': ensure_contrast(mix(text, bg, 0.45), bg, 3.0),
        'focus': link,
        **status_tokens('light', bg, surface),
    }


def dark_tokens(values):
    overrides = {key: value for key, value in (values.get('dark_overrides') or {}).items() if key in DARK_OVERRIDE_KEYS}
    preset = _preset_matches(values)
    if preset and not overrides:
        return dict(preset['dark'])
    primary = values['primary']
    bg = overrides.get('background') or with_lightness(primary, 0.10, 0.5)
    surface = overrides.get('surface') or with_lightness(primary, 0.15, 0.45)
    text = overrides.get('text') or '#E6E8EC'
    heading = mix(values['background'], '#FFFFFF', 0.5) if luminance(values['background']) > 0.8 else '#F5F5F4'
    if contrast(heading, bg) < 4.5:
        heading = text
    hero = with_lightness(primary, 0.07, 0.5)
    surface_muted = mix(surface, text, 0.05)
    link = readable(overrides.get('accent') or values['accent'], (bg, surface, surface_muted))
    return {
        'primary': hero,
        'on_primary': heading,
        'heading': heading,
        'accent': link,
        'accent_hover': shift_lightness(link, 0.07),
        'on_accent': best_on(link, bg),
        'link': link,
        'highlight': ensure_contrast(values['highlight'], hero, 3.0),
        'on_highlight': best_on(ensure_contrast(values['highlight'], hero, 3.0), hero),
        'bg': bg,
        'surface': surface,
        'surface_muted': surface_muted,
        'text': text,
        'muted': readable(mix(text, bg, 0.32), (bg, surface, surface_muted)),
        'line': mix(bg, text, 0.16),
        'border': ensure_contrast(mix(text, bg, 0.5), bg, 3.0),
        'focus': link,
        **status_tokens('dark', bg, surface),
    }


def contrast_report(tokens):
    rows = []
    for fg, bg, minimum, label in CONTRAST_RULES:
        ratio = contrast(tokens[fg], tokens[bg])
        rows.append({'pair': f'{fg}/{bg}', 'label': label, 'ratio': round(ratio, 2), 'minimum': minimum,
                     'ok': ratio >= minimum})
    return rows


def build(values):
    """Light and dark tokens plus their contrast reports for complete, already-validated values."""
    light, dark = light_tokens(values), dark_tokens(values)
    return {
        'light': light, 'dark': dark,
        'report': {'light': contrast_report(light), 'dark': contrast_report(dark)},
        # Shown to the owner: the link colour was darkened or lightened to stay readable.
        'adjusted': {'light_link': light['link'].upper() != values['accent'].upper()},
    }


def validation_errors(values):
    """Field errors (``{field: [message]}``) for a complete set of values; empty when the theme is usable."""
    errors = {}
    if values.get('preset') not in (*PRESETS, 'custom'):
        errors['preset'] = ['Choose a listed preset or "custom".']
    for key in BASE_KEYS:
        if not isinstance(values.get(key), str) or not HEX.match(values[key]):
            errors[key] = ['Use a colour in the form #RRGGBB.']
    for key in ('heading_font', 'body_font', 'reading_font'):
        if values.get(key) not in FONTS:
            errors[key] = ['Choose one of the listed fonts.']
    overrides = values.get('dark_overrides')
    if not isinstance(overrides, dict):
        errors['dark_overrides'] = ['Dark colours must be an object.']
    else:
        for key, value in overrides.items():
            if key not in DARK_OVERRIDE_KEYS or not isinstance(value, str) or not HEX.match(value):
                errors.setdefault('dark_overrides', []).append(f'"{key}" must be one of {", ".join(DARK_OVERRIDE_KEYS)} '
                                                              'with a colour in the form #RRGGBB.')
    if errors:
        return errors
    built = build(values)
    for mode in ('light', 'dark'):
        for row in built['report'][mode]:
            if not row['ok']:
                errors.setdefault('contrast', []).append(
                    f'{mode.capitalize()} mode: {row["label"]} is {row["ratio"]}:1; it needs at least {row["minimum"]}:1.')
    return errors


def normalise(values):
    """Upper-case hex values so comparisons and stored rows are stable."""
    clean = dict(values)
    for key in BASE_KEYS:
        if isinstance(clean.get(key), str):
            clean[key] = clean[key].upper()
    if isinstance(clean.get('dark_overrides'), dict):
        clean['dark_overrides'] = {k: v.upper() if isinstance(v, str) else v for k, v in clean['dark_overrides'].items()}
    return clean
