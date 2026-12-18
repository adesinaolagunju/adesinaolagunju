"""Header, footer and menu settings (phase R4): defaults, validation and what the public site receives.

The menu is an ordered list stored as JSON on ``SiteChrome.navigation``. Built-in pages keep their URLs (only the label
can change); the owner can also add links to other addresses. A built-in page with no published content is never
shown, whatever its setting.
"""
import re
import zoneinfo
from urllib.parse import urlsplit

PAGES = {  # key: (default label, path)
    'about': ('About', '/about'),
    'work': ('Work', '/work'),
    'services': ('Services', '/services'),
    'insights': ('Insights', '/insights'),
    'gallery': ('Gallery', '/gallery'),
    'experience': ('Experience', '/experience'),
    'initiatives': ('Initiatives', '/initiatives'),
    'contact': ('Contact', '/contact'),
    # Phase R6: shown only when the owner switches the page on (Studio ▸ Site ▸ Pages).
    'now': ('Now', '/now'),
    'uses': ('Uses', '/uses'),
    'press': ('Press kit', '/press'),
    # Phase R10 part 3: shown only when switched on in Studio ▸ Site ▸ Features.
    'speaking': ('Speaking', '/speaking'),
    'library': ('Library', '/library'),
}
LOCATIONS = ('header', 'more', 'footer', 'hidden')
# The menu as launched: six pages in the header; Experience and Initiatives in the footer only.
DEFAULT_NAVIGATION = [
    {'key': 'about', 'location': 'header'}, {'key': 'work', 'location': 'header'},
    {'key': 'services', 'location': 'header'}, {'key': 'insights', 'location': 'header'},
    {'key': 'gallery', 'location': 'header'}, {'key': 'contact', 'location': 'header'},
    {'key': 'experience', 'location': 'footer'}, {'key': 'initiatives', 'location': 'footer'},
    {'key': 'now', 'location': 'footer'}, {'key': 'uses', 'location': 'footer'}, {'key': 'press', 'location': 'footer'},
    {'key': 'speaking', 'location': 'footer'}, {'key': 'library', 'location': 'footer'},
]
AVAILABILITY = {
    'hidden': '',
    'available': 'Available for new projects',
    'limited': 'Limited availability',
    'booked': 'Fully booked',
    'not_looking': 'Not taking new work',
}
MAX_ITEMS = 30
MAX_HEADER = 7
SETTING_FIELDS = ('header_cta_enabled', 'header_cta_label', 'header_cta_href', 'availability_status',
                  'availability_text', 'footer_tagline', 'footer_cta_enabled', 'footer_cta_title', 'footer_cta_label',
                  'footer_cta_href', 'footer_note', 'show_local_time', 'time_zone', 'show_back_to_top')
TEXT_LIMITS = {'header_cta_label': 40, 'availability_text': 80, 'footer_tagline': 200, 'footer_cta_title': 120,
               'footer_cta_label': 40, 'footer_note': 120}
DEFAULT_SETTINGS = {
    'header_cta_enabled': False, 'header_cta_label': "Let's talk", 'header_cta_href': '/contact',
    'availability_status': 'hidden', 'availability_text': '', 'footer_tagline': '',
    'footer_cta_enabled': False, 'footer_cta_title': "Let's build something meaningful together.",
    'footer_cta_label': 'Start a conversation', 'footer_cta_href': '/contact', 'footer_note': '',
    'show_local_time': False, 'time_zone': 'Africa/Lagos', 'show_back_to_top': True,
}
INTERNAL_PATH = re.compile(r'^/(?!/)[A-Za-z0-9._~!$&\'()*+,;=:@/%#?-]{0,299}$')


def link_error(value):
    """None when ``value`` is an internal path (/…), an http(s) address, mailto:, or tel:; else a message."""
    value = (value or '').strip()
    if not value:
        return 'Enter a link.'
    if value.startswith('/'):
        return None if INTERNAL_PATH.match(value) else 'Use a path on this site, such as /contact.'
    try:
        parsed = urlsplit(value)
    except ValueError:
        return 'Enter a valid link.'
    if parsed.scheme in ('http', 'https'):
        if not parsed.hostname or parsed.username or parsed.password:
            return 'Enter a valid web address.'
        return None
    if parsed.scheme == 'mailto' and re.fullmatch(r'mailto:[^\s@<>]+@[^\s@<>]+\.[^\s@<>?]+(\?[^\s<>]*)?', value):
        return None
    if parsed.scheme == 'tel' and re.fullmatch(r'tel:\+?[0-9 ()-]{5,20}', value):
        return None
    return 'Use a path on this site (/…), an https:// address, mailto: or tel:.'


def is_external(href):
    return not href.startswith('/')


def complete_navigation(items):
    """The stored list, plus any built-in page it does not mention (appended at its launch location)."""
    items = list(items or [])
    if not items:
        return [dict(item) for item in DEFAULT_NAVIGATION]
    present = {item.get('key') for item in items}
    for default in DEFAULT_NAVIGATION:
        if default['key'] not in present:
            items.append(dict(default))
    return items


def navigation_errors(items):
    if not isinstance(items, list):
        return ['The menu must be a list.']
    if len(items) > MAX_ITEMS:
        return [f'Use at most {MAX_ITEMS} menu items.']
    errors, seen = [], set()
    header = 0
    for index, item in enumerate(items, start=1):
        if not isinstance(item, dict):
            errors.append(f'Item {index} is not valid.')
            continue
        key, location = item.get('key'), item.get('location')
        label = item.get('label', '')
        if key != 'custom' and key not in PAGES:
            errors.append(f'Item {index}: unknown page.')
        elif key != 'custom':
            if key in seen:
                errors.append(f'{PAGES[key][0]} is listed twice.')
            seen.add(key)
        if location not in LOCATIONS:
            errors.append(f'Item {index}: choose Header, More menu, Footer only or Hidden.')
        if location == 'header':
            header += 1
        if not isinstance(label, str) or len(label.strip()) > 40:
            errors.append(f'Item {index}: the label can have up to 40 characters.')
        if key == 'custom':
            if not isinstance(label, str) or not label.strip():
                errors.append(f'Item {index}: a custom link needs a label.')
            message = link_error(item.get('url') if isinstance(item.get('url'), str) else '')
            if message:
                errors.append(f'Item {index}: {message}')
        unknown = set(item) - {'key', 'label', 'location', 'url', 'new_tab'}
        if unknown:
            errors.append(f'Item {index}: unexpected fields.')
    if header > MAX_HEADER:
        errors.append(f'The header has room for {MAX_HEADER} links; move the others to the More menu or the footer.')
    return errors


def clean_navigation(items):
    """Normalised items for storage (labels trimmed, custom fields only where they apply)."""
    clean = []
    for item in items:
        entry = {'key': item['key'], 'location': item['location'], 'label': (item.get('label') or '').strip()}
        if item['key'] == 'custom':
            entry['url'] = item['url'].strip()
            entry['new_tab'] = bool(item.get('new_tab'))
        clean.append(entry)
    return clean


def settings_errors(values):
    errors = {}
    for field, limit in TEXT_LIMITS.items():
        if not isinstance(values.get(field), str) or len(values[field]) > limit:
            errors[field] = [f'Up to {limit} characters.']
    for field in ('header_cta_enabled', 'footer_cta_enabled', 'show_local_time', 'show_back_to_top'):
        if not isinstance(values.get(field), bool):
            errors[field] = ['Choose yes or no.']
    if values.get('availability_status') not in AVAILABILITY:
        errors['availability_status'] = ['Choose a listed status.']
    if values.get('time_zone') not in zoneinfo.available_timezones():
        errors['time_zone'] = ['Choose a time zone from the list, for example Africa/Lagos.']
    for field, enabled in (('header_cta', 'header_cta_enabled'), ('footer_cta', 'footer_cta_enabled')):
        href = values.get(f'{field}_href')
        message = link_error(href) if isinstance(href, str) else 'Enter a link.'
        if message and (values.get(enabled) or (isinstance(href, str) and href.strip())):
            errors[f'{field}_href'] = [message]
        if values.get(enabled) is True and not (values.get(f'{field}_label') or '').strip():
            errors[f'{field}_label'] = ['A button needs a label.']
    if values.get('footer_cta_enabled') is True and not (values.get('footer_cta_title') or '').strip():
        errors['footer_cta_title'] = ['The call to action needs a title.']
    return errors


def public_chrome(navigation, settings, published_keys, headline=''):
    """What the public site receives: resolved menu groups, the header button, availability and footer settings."""
    header, more, footer = [], [], []
    for item in complete_navigation(navigation):
        key, location = item.get('key'), item.get('location')
        if location == 'hidden':
            continue
        if key == 'custom':
            href = item.get('url', '')
            if link_error(href):
                continue
            link = {'key': 'custom', 'label': item.get('label', '').strip(), 'href': href,
                    'external': is_external(href), 'new_tab': bool(item.get('new_tab'))}
        elif key in PAGES and key in published_keys:
            default_label, path = PAGES[key]
            link = {'key': key, 'label': (item.get('label') or '').strip() or default_label, 'href': path,
                    'external': False, 'new_tab': False}
        else:
            continue
        if location == 'header':
            header.append(link)
        elif location == 'more':
            more.append(link)
        footer.append(link)
    status = settings['availability_status']
    availability = None if status == 'hidden' else {
        'status': status, 'text': settings['availability_text'].strip() or AVAILABILITY[status]}

    def button(enabled, label, href):
        if not enabled or link_error(href) or not label.strip():
            return None
        return {'label': label.strip(), 'href': href.strip(), 'external': is_external(href.strip())}

    cta = button(settings['header_cta_enabled'], settings['header_cta_label'], settings['header_cta_href'])
    footer_cta = button(settings['footer_cta_enabled'], settings['footer_cta_label'], settings['footer_cta_href'])
    if footer_cta:
        footer_cta['title'] = settings['footer_cta_title'].strip()
    return {
        'header': header, 'more': more, 'footer_links': footer,
        'cta': cta, 'availability': availability,
        'footer': {
            'tagline': settings['footer_tagline'].strip() or headline,
            'cta': footer_cta,
            'note': settings['footer_note'].strip(),
            'time_zone': settings['time_zone'] if settings['show_local_time'] else None,
            'back_to_top': settings['show_back_to_top'],
        },
    }
