"""Home page builder (phase R5): which blocks the home page shows, in what order, with what titles.

The layout is an ordered list stored as JSON on ``HomeLayout.sections``. The hero is always first and is not part of the
list. With no saved layout, the home page is exactly the launch page (``DEFAULT_SECTIONS``); the four blocks added in R5
(services, skills, certifications, gallery) start switched off.
"""

# kind: default title, (min, max, default) count or None, sources (first = default) or (), default enabled
KINDS = {
    'highlights': {'title': 'Highlights', 'limit': None, 'sources': (), 'enabled': True, 'name': 'Highlights strip'},
    'pillars': {'title': 'What guides the work', 'limit': None, 'sources': (), 'enabled': True, 'name': 'Pillars'},
    'featured_work': {'title': 'Selected work', 'limit': (1, 6, 3), 'sources': ('featured', 'latest'), 'enabled': True,
                      'name': 'Case studies'},
    'journey': {'title': 'The journey so far', 'limit': (1, 8, 3), 'sources': (), 'enabled': True, 'name': 'Journey'},
    'insights': {'title': 'Latest insights', 'limit': (1, 6, 3), 'sources': ('featured', 'latest'), 'enabled': True,
                 'name': 'Articles'},
    'initiatives': {'title': 'Teaching and initiatives', 'limit': (1, 6, 3), 'sources': (), 'enabled': True,
                    'name': 'Initiatives and teaching'},
    'services': {'title': 'How I can help', 'limit': (1, 6, 3), 'sources': (), 'enabled': False, 'name': 'Services'},
    'skills': {'title': 'Skills and tools', 'limit': (1, 16, 8), 'sources': (), 'enabled': False, 'name': 'Skills'},
    'certifications': {'title': 'Certifications', 'limit': (1, 12, 6), 'sources': (), 'enabled': False,
                       'name': 'Certifications'},
    'gallery': {'title': 'From the gallery', 'limit': (2, 12, 6), 'sources': ('featured', 'latest'), 'enabled': False,
                'name': 'Gallery'},
    # Phase R10: shown only when Testimonials is switched on in Studio ▸ Site ▸ Features.
    'testimonials': {'title': 'What people say', 'limit': (1, 6, 3), 'sources': (), 'enabled': False,
                     'name': 'Testimonials'},
    # Phase R10 part 2: a band of numbers (Studio ▸ More content ▸ Stats).
    'stats': {'title': 'In numbers', 'limit': (2, 8, 4), 'sources': (), 'enabled': False, 'name': 'Stats band'},
    'closing': {'title': '', 'limit': None, 'sources': (), 'enabled': True, 'name': 'Closing invitation'},
}
# The launch page: highlights, pillars, selected work, journey, insights, initiatives, closing; new blocks off at the end.
LAUNCH_ORDER = ('highlights', 'stats', 'pillars', 'featured_work', 'journey', 'insights', 'initiatives',
                'services', 'skills', 'certifications', 'gallery', 'testimonials', 'closing')
FIELDS = {'kind', 'enabled', 'title', 'intro', 'limit', 'source'}


def default_entry(kind):
    spec = KINDS[kind]
    entry = {'kind': kind, 'enabled': spec['enabled'], 'title': '', 'intro': ''}
    if spec['limit']:
        entry['limit'] = spec['limit'][2]
    if spec['sources']:
        entry['source'] = spec['sources'][0]
    return entry


def default_sections():
    return [default_entry(kind) for kind in LAUNCH_ORDER]


def complete(sections):
    """The stored list plus any block it does not mention (added switched off before the closing block, or at the end)."""
    sections = [dict(item) for item in (sections or [])]
    if not sections:
        return default_sections()
    present = {item.get('kind') for item in sections}
    for kind in LAUNCH_ORDER:
        if kind not in present:
            entry = {**default_entry(kind), 'enabled': False}
            closing = next((index for index, item in enumerate(sections) if item.get('kind') == 'closing'), None)
            sections.insert(closing if closing is not None else len(sections), entry)
    return sections


def errors(sections):
    if not isinstance(sections, list):
        return ['The layout must be a list.']
    if len(sections) > len(KINDS):
        return ['Each block can appear once.']
    problems, seen = [], set()
    for index, item in enumerate(sections, start=1):
        if not isinstance(item, dict):
            problems.append(f'Block {index} is not valid.')
            continue
        kind = item.get('kind')
        if kind not in KINDS:
            problems.append(f'Block {index}: unknown block.')
            continue
        name = KINDS[kind]['name']
        if kind in seen:
            problems.append(f'{name} is listed twice.')
        seen.add(kind)
        if set(item) - FIELDS:
            problems.append(f'{name}: unexpected fields.')
        if not isinstance(item.get('enabled'), bool):
            problems.append(f'{name}: choose shown or hidden.')
        for field, limit in (('title', 120), ('intro', 300)):
            value = item.get(field, '')
            if not isinstance(value, str) or len(value) > limit:
                problems.append(f'{name}: the {field} can have up to {limit} characters.')
        spec = KINDS[kind]
        if spec['limit']:
            low, high, _ = spec['limit']
            value = item.get('limit')
            if not isinstance(value, int) or isinstance(value, bool) or not low <= value <= high:
                problems.append(f'{name}: show between {low} and {high} items.')
        elif 'limit' in item:
            problems.append(f'{name}: has no item count.')
        if spec['sources']:
            if item.get('source') not in spec['sources']:
                problems.append(f'{name}: choose {" or ".join(spec["sources"])}.')
        elif 'source' in item:
            problems.append(f'{name}: has no source choice.')
    return problems


def clean(sections):
    result = []
    for item in sections:
        entry = {'kind': item['kind'], 'enabled': item['enabled'], 'title': item.get('title', '').strip(),
                 'intro': item.get('intro', '').strip()}
        if 'limit' in item:
            entry['limit'] = item['limit']
        if 'source' in item:
            entry['source'] = item['source']
        result.append(entry)
    return result


def public_layout(sections):
    """Enabled blocks in order, with the title resolved (empty title = the default)."""
    layout = []
    for item in complete(sections):
        if not item.get('enabled'):
            continue
        spec = KINDS.get(item.get('kind'))
        if not spec:
            continue
        entry = {'kind': item['kind'], 'title': (item.get('title') or '').strip() or spec['title'],
                 'intro': (item.get('intro') or '').strip()}
        if spec['limit']:
            entry['limit'] = item.get('limit', spec['limit'][2])
        if spec['sources']:
            entry['source'] = item.get('source', spec['sources'][0])
        layout.append(entry)
    return layout


PRESETS = {
    'original': {'name': 'Original', 'description': 'The home page as launched.',
                 'order': LAUNCH_ORDER, 'on': ('highlights', 'pillars', 'featured_work', 'journey', 'insights',
                                                'initiatives', 'closing')},
    'portfolio': {'name': 'Developer portfolio', 'description': 'Work first, then services, skills and certificates.',
                  'order': ('highlights', 'stats', 'featured_work', 'services', 'skills', 'certifications', 'insights', 'pillars',
                            'journey', 'initiatives', 'gallery', 'testimonials', 'closing'),
                  'on': ('highlights', 'stats', 'featured_work', 'services', 'skills', 'certifications', 'insights', 'testimonials',
                         'closing')},
    'educator': {'name': 'Educator', 'description': 'Teaching and story first, with writing and photos.',
                 'order': ('highlights', 'stats', 'initiatives', 'pillars', 'journey', 'insights', 'gallery', 'featured_work',
                           'certifications', 'services', 'skills', 'testimonials', 'closing'),
                 'on': ('highlights', 'stats', 'initiatives', 'pillars', 'journey', 'insights', 'gallery', 'closing')},
    'consultant': {'name': 'Consultant', 'description': 'Services and proof first, then case studies and writing.',
                   'order': ('highlights', 'stats', 'services', 'featured_work', 'certifications', 'pillars', 'insights',
                             'journey', 'initiatives', 'skills', 'gallery', 'testimonials', 'closing'),
                   'on': ('highlights', 'stats', 'services', 'testimonials', 'featured_work', 'certifications', 'pillars', 'insights',
                          'closing')},
}


def preset_sections(key):
    preset = PRESETS[key]
    return [{**default_entry(kind), 'enabled': kind in preset['on']} for kind in preset['order']]
