"""Editable public wording (phase R6): the registry of keys, their defaults and limits, and validation.

The Studio stores only the owner's overrides; an empty value means "use the default". The frontend keeps the same
defaults in ``frontend/lib/site-copy.ts`` (``tests/test_site_text_and_pages.py`` checks the two lists agree), so a page
still reads well when the backend is unavailable.
"""
from .chrome import link_error

# key: (group, label, default, max length, kind)  kind: 'text' | 'link'
KEYS = {
    'home.hero.primary_label': ('Home page', 'Hero: first button', 'Explore my work', 40, 'text'),
    'home.hero.primary_href': ('Home page', 'Hero: first button link', '/work', 300, 'link'),
    'home.hero.secondary_label': ('Home page', 'Hero: second button', 'Read my insights', 40, 'text'),
    'home.hero.secondary_href': ('Home page', 'Hero: second button link', '/insights', 300, 'link'),
    'home.hero.tertiary_label': ('Home page', 'Hero: text link', 'Work with me', 40, 'text'),
    'home.hero.tertiary_href': ('Home page', 'Hero: text link target', '/services', 300, 'link'),
    'home.work.read_more': ('Home page', 'Case study link', 'Read the case study', 40, 'text'),
    'home.journey.read_more': ('Home page', 'Journey link', 'Read my story', 40, 'text'),
    'home.closing.primary_label': ('Home page', 'Closing band: first button', 'Work with me', 40, 'text'),
    'home.closing.primary_href': ('Home page', 'Closing band: first button link', '/services', 300, 'link'),
    'home.closing.secondary_label': ('Home page', 'Closing band: second button', 'Get in touch', 40, 'text'),
    'work.eyebrow': ('Work', 'Small label above the title', 'Engineering portfolio', 60, 'text'),
    'work.title': ('Work', 'Page title', 'Selected case studies', 80, 'text'),
    'work.intro': ('Work', 'Intro line', 'Public work only. Private and confidential material is never rendered here.', 300, 'text'),
    'work.read_more': ('Work', 'Case study link', 'Read the case study', 40, 'text'),
    'work.testimonials_title': ('Work', 'Testimonials heading on a case study', 'What people said', 80, 'text'),
    'insights.eyebrow': ('Insights', 'Small label above the title', 'Insights', 60, 'text'),
    'insights.title': ('Insights', 'Page title', 'Essays and notes', 80, 'text'),
    'services.eyebrow': ('Services', 'Small label above the title', 'Work together', 60, 'text'),
    'services.title': ('Services', 'Page title', 'Services', 80, 'text'),
    'services.intro': ('Services', 'Intro line', 'Services currently offered. Pick one to start an enquiry.', 300, 'text'),
    'services.cta': ('Services', 'Button on each service', 'Discuss your project', 40, 'text'),
    'services.process_title': ('Services', 'Process heading', 'How I work', 80, 'text'),
    'services.testimonials_title': ('Services', 'Testimonials heading under a service', 'What clients say', 80, 'text'),
    'services.quote_label': ('Services', 'Price text when you quote per project', 'Contact for a quote', 40, 'text'),
    'services.faq_title': ('Services', 'Questions heading', 'Frequently asked questions', 80, 'text'),
    'gallery.title': ('Gallery', 'Page title', 'Gallery', 80, 'text'),
    'gallery.intro': ('Gallery', 'Intro line', 'Published photographs and their stories.', 300, 'text'),
    'initiatives.title': ('Initiatives', 'Page title', 'Initiatives', 80, 'text'),
    'experience.download': ('Experience', 'Résumé download link', 'Download résumé (PDF)', 60, 'text'),
    'experience.awards_title': ('Experience', 'Awards heading', 'Awards and honours', 80, 'text'),
    'experience.languages_title': ('Experience', 'Languages heading', 'Languages', 80, 'text'),
    'experience.print': ('Experience', 'Print button', 'Print', 40, 'text'),
    'experience.copy_link': ('Experience', 'Copy link button', 'Copy link', 40, 'text'),
    'about.facts_title': ('About', 'Quick facts heading', 'At a glance', 80, 'text'),
    'about.story_title': ('About', 'Story heading', 'Story', 80, 'text'),
    'about.timeline_title': ('About', 'Timeline heading', 'Timeline', 80, 'text'),
    'about.philosophy_title': ('About', 'Philosophy heading', 'Philosophy', 80, 'text'),
    'about.pillars_title': ('About', 'Pillars heading', 'Pillars', 80, 'text'),
    'about.influences_title': ('About', 'Influences heading', 'Influences', 80, 'text'),
    'about.continue_reading': ('About', 'Long chapter: "read more" label', 'Continue reading', 40, 'text'),
    'about.influences_note': ('About', 'Note under Influences', 'Influence does not imply endorsement.', 200, 'text'),
    'contact.title': ('Contact', 'Page title', 'Contact', 80, 'text'),
    'contact.intro': ('Contact', 'Intro line', 'Send a message using the form below.', 300, 'text'),
    'contact.form_title': ('Contact', 'Form heading', 'Send a message', 80, 'text'),
    'contact.channels_title': ('Contact', 'Channels heading', 'Other ways to connect', 80, 'text'),
    'contact.faq_title': ('Contact', 'Questions heading', 'Frequently asked questions', 80, 'text'),
    'speaking.title': ('Speaking', 'Page title', 'Speaking', 80, 'text'),
    'speaking.intro': ('Speaking', 'Intro line', 'Talks, workshops and panels: the topics I speak on and where I have spoken.', 300, 'text'),
    'speaking.topics_title': ('Speaking', 'Topics heading', 'Topics', 80, 'text'),
    'speaking.talks_title': ('Speaking', 'Past talks heading', 'Past talks', 80, 'text'),
    'speaking.cta_label': ('Speaking', 'Invitation button', 'Invite me to speak', 40, 'text'),
    'speaking.cta_href': ('Speaking', 'Invitation button link', '/contact?type=teaching_speaking', 300, 'link'),
    'library.title': ('Library', 'Page title', 'Library', 80, 'text'),
    'library.intro': ('Library', 'Intro line', 'Books that shaped my thinking, what I am reading now, and words I return to.', 300, 'text'),
    'library.quotes_title': ('Library', 'Quotes heading', 'Words I return to', 80, 'text'),
    'footer.explore': ('Footer', 'Menu column heading', 'Explore', 40, 'text'),
    'footer.resources': ('Footer', 'Resources column heading', 'Resources', 40, 'text'),
    'footer.back_to_top': ('Footer', 'Back to top link', 'Back to top', 40, 'text'),
}
GROUPS = ('Home page', 'Work', 'Insights', 'Services', 'Gallery', 'Initiatives', 'Experience', 'About', 'Contact', 'Speaking',
          'Library', 'Footer')


def errors(values):
    """Field errors for an overrides object ``{key: text}``; empty strings are allowed (they mean the default)."""
    if not isinstance(values, dict):
        return {'values': ['Send the wording as an object.']}
    problems = {}
    for key, value in values.items():
        if key not in KEYS:
            problems.setdefault('values', []).append(f'Unknown text "{str(key)[:60]}".')
            continue
        _group, label, _default, limit, kind = KEYS[key]
        if not isinstance(value, str):
            problems[key] = ['Enter text.']
        elif len(value.strip()) > limit:
            problems[key] = [f'{label}: up to {limit} characters.']
        elif kind == 'link' and value.strip() and link_error(value.strip()):
            problems[key] = [f'{label}: {link_error(value.strip())}']
    return problems


def clean(values):
    """Only non-empty overrides that differ from the default are stored."""
    result = {}
    for key, value in values.items():
        value = value.strip()
        if value and value != KEYS[key][2]:
            result[key] = value
    return result


def public_overrides(stored):
    """What the public site receives: valid overrides only (a key removed from the registry is ignored)."""
    result = {}
    for key, value in (stored or {}).items():
        if key in KEYS and isinstance(value, str) and value.strip() and not errors({key: value}):
            result[key] = value.strip()
    return result


def registry():
    return [{'key': key, 'group': group, 'label': label, 'default': default, 'max_length': limit, 'kind': kind}
            for key, (group, label, default, limit, kind) in KEYS.items()]
