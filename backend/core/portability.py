"""Phase R11 part 1: moving content in and out of the site.

Import reads a JSON Resume file (https://jsonresume.org/schema) or LinkedIn's "Download your data" export (the ZIP,
or one of its CSV files) and turns it into a list of items: jobs, education, skills, credentials, awards and
languages. Nothing is written while reading. The owner ticks the items to keep; ``apply_items`` then checks each one
again and creates it as a **draft** in one transaction. Organisations are found by name or created, as in the Studio.

Export writes every piece of a profile's content to one JSON file (a backup, or a move to another install), and the
public résumé as JSON Resume.

Safety: files are parsed with the standard library only. The ZIP reader opens only the known CSV names, refuses
members that are too large once unpacked (zip bombs), and never extracts to disk. Every text is cut to its field's
length; every link must be http(s) without credentials; nothing here publishes.
"""
import csv
import io
import json
import re
import zipfile
from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.serializers import serialize
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify

from .models import (AdminAuditEvent, AdminRecoveryCode, AdminSession, AdminTwoFactor, AnalyticsDaily, Award,
                     CareerOrganization, ContactMessage, ContentAudit, Credential, Education, EnquiryType, Experience,
                     Language, MediaAsset, MediaUsage, PrivacySettings, SiteProfile, Skill, SkillGroup,
                     validate_http_url, validate_partial_date)

MAX_FILE_BYTES = 8 * 1024 * 1024
MAX_MEMBER_BYTES = 4 * 1024 * 1024
MAX_UNPACKED_BYTES = 16 * 1024 * 1024   # all members together
MAX_ITEMS = 500
KINDS = ('job', 'education', 'skill', 'credential', 'award', 'language')


class ImportFileError(Exception):
    """The file cannot be read; the message is shown to the owner."""


# --------------------------------------------------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------------------------------------------------

def _text(value, limit):
    return ' '.join(str(value or '').split())[:limit] if not isinstance(value, (dict, list)) else ''


def _block(value, limit=5000):
    """Multi-line text: keeps line breaks, trims each line and the whole."""
    if isinstance(value, (dict, list)) or value is None:
        return ''
    lines = [line.strip() for line in str(value).replace('\r\n', '\n').split('\n')]
    return '\n'.join(lines).strip()[:limit]


def _url(value):
    text = _text(value, 500)
    try:
        return validate_http_url(text, 'Link') if text else ''
    except DjangoValidationError:
        return ''


MONTHS = {name: index for index, names in enumerate(
    (('jan', 'january'), ('feb', 'february'), ('mar', 'march'), ('apr', 'april'), ('may',), ('jun', 'june'),
     ('jul', 'july'), ('aug', 'august'), ('sep', 'sept', 'september'), ('oct', 'october'), ('nov', 'november'),
     ('dec', 'december')), 1) for name in names}


def parse_date(value):
    """A partial date from "2019", "2019-03", "2019-03-04", "Mar 2019", "March 2019", "03/2019" or "4 Mar 2019".
    Returns {precision, year, month, day} or None. Never invents a missing part."""
    text = _text(value, 40).lower().replace(',', ' ')
    if not text or text in ('present', 'now', 'current'):
        return None
    found = None
    if match := re.fullmatch(r'(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?(?:t.*)?', text):
        year, month, day = match.groups()
        found = (int(year), int(month) if month else None, int(day) if day else None)
    elif match := re.fullmatch(r'(\d{1,2})/(\d{4})', text):
        found = (int(match.group(2)), int(match.group(1)), None)
    elif match := re.fullmatch(r'(?:(\d{1,2})\s+)?([a-z]+)\.?\s+(\d{4})', text):
        month = MONTHS.get(match.group(2))
        if month:
            found = (int(match.group(3)), month, int(match.group(1)) if match.group(1) else None)
    if not found:
        return None
    year, month, day = found
    precision = 'day' if day else 'month' if month else 'year'
    try:
        validate_partial_date(precision, year, month, day, 'Date')
    except DjangoValidationError:
        return None
    if not 1900 <= year <= date.today().year + 10:
        return None
    return {'precision': precision, 'year': year, 'month': month, 'day': day}


def _date_from(data, key):
    """A partial date that came back from the browser: checked again, never trusted."""
    value = data.get(key)
    if not isinstance(value, dict):
        return None
    try:
        year = value.get('year')
        month = value.get('month')
        day = value.get('day')
        precision = value.get('precision')
        if not isinstance(year, int) or (month is not None and not isinstance(month, int)) or (day is not None and not isinstance(day, int)):
            return None
        validate_partial_date(precision, year, month, day, 'Date')
    except DjangoValidationError:
        return None
    return {'precision': precision, 'year': year, 'month': month, 'day': day} if precision else None


def date_label(value):
    if not value:
        return ''
    if value['precision'] == 'year':
        return str(value['year'])
    month = date(2000, value['month'], 1).strftime('%b')
    return f"{month} {value['year']}" if value['precision'] == 'month' else f"{value['day']} {month} {value['year']}"


def _span(start, end, current):
    if not start:
        return 'No start date'
    return f"{date_label(start)} – {'now' if current else date_label(end) or '?'}"


PROFICIENCY_WORDS = (
    ('native', ('native', 'bilingual', 'mother tongue', 'first language')),
    ('fluent', ('fluent', 'full professional', 'c2', 'c1')),
    ('professional', ('professional working', 'professional', 'working', 'b2')),
    ('conversational', ('conversational', 'limited working', 'intermediate', 'b1')),
    ('basic', ('elementary', 'basic', 'beginner', 'a1', 'a2')),
)


def proficiency(value):
    """A language level from free text. Unknown text becomes "professional", and the original is shown in the
    preview so the owner can correct it."""
    text = str(value or '').lower()
    for level, words in PROFICIENCY_WORDS:
        if any(word in text for word in words):
            return level
    return 'professional'


# --------------------------------------------------------------------------------------------------------------------
# Reading files into raw items (kind + data)
# --------------------------------------------------------------------------------------------------------------------

def _job(role, organization, start, end, *, location='', summary='', highlights=(), employment_type='', current=None):
    return {'kind': 'job', 'data': {
        'role': _text(role, 200), 'organization': _text(organization, 200), 'location': _text(location, 200),
        'summary': _block(summary), 'achievements': [_text(item, 500) for item in highlights if _text(item, 500)][:20],
        'employment_type': _text(employment_type, 80), 'start': start, 'end': None if current else end,
        'is_current': bool(start and not end) if current is None else current,
    }}


def from_json_resume(document):
    if not isinstance(document, dict):
        raise ImportFileError('This JSON file is not a JSON Resume (it should start with "{" and have sections such as "work").')
    known = ('work', 'volunteer', 'education', 'skills', 'certificates', 'awards', 'languages')
    if not any(isinstance(document.get(key), list) for key in known):
        raise ImportFileError('No résumé sections found. A JSON Resume file has lists such as "work", "education" and "skills".')

    def rows(key):
        return [row for row in document.get(key) or [] if isinstance(row, dict)] if isinstance(document.get(key), list) else []

    items = []
    for row in rows('work'):
        items.append(_job(row.get('position'), row.get('name') or row.get('company'), parse_date(row.get('startDate')),
                          parse_date(row.get('endDate')), location=row.get('location'), summary=row.get('summary') or row.get('description'),
                          highlights=row.get('highlights') if isinstance(row.get('highlights'), list) else ()))
    for row in rows('volunteer'):
        items.append(_job(row.get('position'), row.get('organization'), parse_date(row.get('startDate')), parse_date(row.get('endDate')),
                          summary=row.get('summary'), highlights=row.get('highlights') if isinstance(row.get('highlights'), list) else (),
                          employment_type='Volunteer'))
    for row in rows('education'):
        start, end = parse_date(row.get('startDate')), parse_date(row.get('endDate'))
        items.append({'kind': 'education', 'data': {
            'degree': _text(row.get('studyType') or row.get('area'), 200), 'field_of_study': _text(row.get('area') if row.get('studyType') else '', 200),
            'organization': _text(row.get('institution'), 200), 'summary': _block(row.get('score') and f"Grade: {_text(row.get('score'), 80)}"),
            'start': start, 'end': end, 'is_current': bool(start and not end)}})
    for row in rows('skills'):
        keywords = [_text(word, 160) for word in row.get('keywords') or [] if _text(word, 160)] if isinstance(row.get('keywords'), list) else []
        name = _text(row.get('name'), 160)
        if keywords:
            items.extend({'kind': 'skill', 'data': {'name': word, 'group': name or 'Skills'}} for word in keywords)
        elif name:
            items.append({'kind': 'skill', 'data': {'name': name, 'group': 'Skills'}})
    for row in rows('certificates'):
        items.append({'kind': 'credential', 'data': {
            'title': _text(row.get('name'), 200), 'issuer': _text(row.get('issuer'), 200), 'issued': parse_date(row.get('date')),
            'expires': None, 'verified_url': _url(row.get('url')), 'credential_id': ''}})
    for row in rows('awards'):
        issued = parse_date(row.get('date'))
        items.append({'kind': 'award', 'data': {
            'title': _text(row.get('title'), 160), 'issuer': _text(row.get('awarder'), 160), 'year': issued['year'] if issued else None,
            'description': _text(row.get('summary'), 500)}})
    for row in rows('languages'):
        items.append({'kind': 'language', 'data': {
            'name': _text(row.get('language'), 60), 'proficiency': proficiency(row.get('fluency')), 'stated': _text(row.get('fluency'), 80)}})
    return items


# LinkedIn's export: file name -> the columns each item needs. Column names vary a little between export versions.
LINKEDIN_FILES = {
    'positions.csv': 'job', 'education.csv': 'education', 'skills.csv': 'skill', 'certifications.csv': 'credential',
    'honors.csv': 'award', 'languages.csv': 'language',
}
LINKEDIN_MARKERS = {'job': 'title', 'education': 'school name', 'skill': 'name', 'credential': 'authority', 'award': 'title', 'language': 'proficiency'}


def _csv_rows(text, marker):
    """Rows of a LinkedIn CSV as dicts with lower-case keys. Some exports put notes above the header line, so the
    header is the first line that contains the expected column."""
    lines = text.lstrip('\ufeff').splitlines()
    for index, line in enumerate(lines[:20]):
        if marker in line.lower():
            reader = csv.DictReader(io.StringIO('\n'.join(lines[index:])))
            rows = []
            for row in reader:
                rows.append({(key or '').strip().lower(): (value or '').strip() for key, value in row.items() if key and isinstance(value, str)})
                if len(rows) > MAX_ITEMS:   # enough to say the file is too big; preview() refuses it
                    break
            return rows
    return []


def _linkedin_items(kind, rows):
    items = []
    for row in rows:
        if kind == 'job':
            items.append(_job(row.get('title'), row.get('company name'), parse_date(row.get('started on')), parse_date(row.get('finished on')),
                              location=row.get('location'), summary=row.get('description')))
        elif kind == 'education':
            start, end = parse_date(row.get('start date')), parse_date(row.get('end date'))
            items.append({'kind': 'education', 'data': {
                'degree': _text(row.get('degree name'), 200), 'field_of_study': '', 'organization': _text(row.get('school name'), 200),
                'summary': _block(row.get('notes')), 'start': start, 'end': end, 'is_current': bool(start and not end)}})
        elif kind == 'skill' and _text(row.get('name'), 160):
            items.append({'kind': 'skill', 'data': {'name': _text(row.get('name'), 160), 'group': 'Imported skills'}})
        elif kind == 'credential':
            items.append({'kind': 'credential', 'data': {
                'title': _text(row.get('name'), 200), 'issuer': _text(row.get('authority'), 200), 'issued': parse_date(row.get('started on')),
                'expires': parse_date(row.get('finished on')), 'verified_url': _url(row.get('url')), 'credential_id': _text(row.get('license number'), 200)}})
        elif kind == 'award':
            issued = parse_date(row.get('issued on'))
            items.append({'kind': 'award', 'data': {
                'title': _text(row.get('title'), 160), 'issuer': '', 'year': issued['year'] if issued else None, 'description': _text(row.get('description'), 500)}})
        elif kind == 'language' and _text(row.get('name'), 60):
            items.append({'kind': 'language', 'data': {
                'name': _text(row.get('name'), 60), 'proficiency': proficiency(row.get('proficiency')), 'stated': _text(row.get('proficiency'), 80)}})
    return items


def _decode(raw):
    try:
        return raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        return raw.decode('latin-1')


def from_linkedin_zip(raw):
    try:
        archive = zipfile.ZipFile(io.BytesIO(raw))
    except zipfile.BadZipFile:
        raise ImportFileError('This ZIP file cannot be opened.') from None
    items, found, unpacked = [], [], 0
    with archive:
        for info in archive.infolist():
            name = info.filename.rsplit('/', 1)[-1].lower()
            kind = LINKEDIN_FILES.get(name)
            if not kind or info.is_dir():
                continue
            if info.file_size > MAX_MEMBER_BYTES:
                raise ImportFileError(f'{info.filename} is too large to read.')
            unpacked += info.file_size
            if unpacked > MAX_UNPACKED_BYTES or len(found) >= 20:
                raise ImportFileError('This ZIP has too much in it to read. Choose the LinkedIn export itself, or one of its CSV files.')
            with archive.open(info) as member:
                # Read at most the limit even if the size in the ZIP's header is wrong.
                text = _decode(member.read(MAX_MEMBER_BYTES + 1)[:MAX_MEMBER_BYTES])
            found.append(name)
            items.extend(_linkedin_items(kind, _csv_rows(text, LINKEDIN_MARKERS[kind])))
            if len(items) > MAX_ITEMS:
                break
    if not found:
        raise ImportFileError('No LinkedIn files found in this ZIP. It should contain files such as Positions.csv, Education.csv and Skills.csv.')
    return items


def from_linkedin_csv(name, raw):
    text = _decode(raw)
    kind = LINKEDIN_FILES.get(name.rsplit('/', 1)[-1].lower())
    if not kind:
        raise ImportFileError('Use one of LinkedIn\'s files: Positions.csv, Education.csv, Skills.csv, Certifications.csv, Honors.csv or Languages.csv.')
    return _linkedin_items(kind, _csv_rows(text, LINKEDIN_MARKERS[kind]))


def read_file(name, raw):
    """Raw items from an uploaded file, and the name of its format."""
    if len(raw) > MAX_FILE_BYTES:
        raise ImportFileError('The file is larger than 8 MB.')
    lower = (name or '').lower()
    if lower.endswith('.zip') or raw[:4] == b'PK\x03\x04':
        return 'LinkedIn export', from_linkedin_zip(raw)
    if lower.endswith('.csv'):
        return 'LinkedIn export', from_linkedin_csv(lower, raw)
    if lower.endswith('.json') or raw.lstrip()[:1] == b'{':
        try:
            document = json.loads(_decode(raw))
        except (ValueError, RecursionError):
            raise ImportFileError('This JSON file cannot be read. Check that it is a complete JSON Resume file.') from None
        return 'JSON Resume', from_json_resume(document)
    raise ImportFileError('Use a JSON Resume file (.json) or your LinkedIn data export (.zip, or one of its .csv files).')


# --------------------------------------------------------------------------------------------------------------------
# Checking items against the profile: problems and duplicates
# --------------------------------------------------------------------------------------------------------------------

def _key(*parts):
    return '|'.join(' '.join(str(part or '').casefold().split()) for part in parts)


def clean_data(kind, data):
    """The item's fields, re-checked from scratch (they may come back from the browser), and its problem or ''."""
    data = data if isinstance(data, dict) else {}
    if kind == 'job':
        start, end = _date_from(data, 'start'), _date_from(data, 'end')
        current = bool(data.get('is_current')) and not end
        lines = data.get('achievements') if isinstance(data.get('achievements'), list) else []
        clean = {'role': _text(data.get('role'), 200), 'organization': _text(data.get('organization'), 200), 'location': _text(data.get('location'), 200),
                 'summary': _block(data.get('summary')), 'achievements': [_text(item, 500) for item in lines if _text(item, 500)][:20],
                 'employment_type': _text(data.get('employment_type'), 80), 'start': start, 'end': None if current else end, 'is_current': current}
        problem = 'No job title.' if not clean['role'] else 'No start date: add this role by hand.' if not start else ''
    elif kind == 'education':
        start, end = _date_from(data, 'start'), _date_from(data, 'end')
        current = bool(data.get('is_current')) and not end
        clean = {'degree': _text(data.get('degree'), 200), 'field_of_study': _text(data.get('field_of_study'), 200),
                 'organization': _text(data.get('organization'), 200), 'summary': _block(data.get('summary')),
                 'start': start, 'end': None if current else end, 'is_current': current}
        problem = ('No qualification name (degree or course).' if not clean['degree']
                   else 'No start date: add this entry by hand.' if not start else '')
    elif kind == 'skill':
        clean = {'name': _text(data.get('name'), 160), 'group': _text(data.get('group'), 160) or 'Imported skills'}
        problem = '' if clean['name'] else 'No skill name.'
    elif kind == 'credential':
        clean = {'title': _text(data.get('title'), 200), 'issuer': _text(data.get('issuer'), 200), 'issued': _date_from(data, 'issued'),
                 'expires': _date_from(data, 'expires'), 'verified_url': _url(data.get('verified_url')), 'credential_id': _text(data.get('credential_id'), 200)}
        problem = 'No name.' if not clean['title'] else 'No issue date: add this credential by hand.' if not clean['issued'] else ''
    elif kind == 'award':
        year = data.get('year')
        clean = {'title': _text(data.get('title'), 160), 'issuer': _text(data.get('issuer'), 160),
                 'year': year if isinstance(year, int) and 1950 <= year <= 2100 else None, 'description': _text(data.get('description'), 500)}
        problem = '' if clean['title'] else 'No title.'
    elif kind == 'language':
        level = data.get('proficiency')
        clean = {'name': _text(data.get('name'), 60), 'proficiency': level if level in Language.Proficiency.values else 'professional',
                 'stated': _text(data.get('stated'), 80)}
        problem = '' if clean['name'] else 'No language name.'
    else:
        return {}, 'Unknown kind of item.'
    return clean, problem


def _identity(kind, data):
    """What makes two items the same, for spotting duplicates."""
    start_year = (data.get('start') or {}).get('year') if kind in ('job', 'education') else None
    return {
        'job': lambda: _key(data['role'], data['organization'], start_year),
        'education': lambda: _key(data['degree'], data['organization']),
        'skill': lambda: _key(data['name']),
        'credential': lambda: _key(data['title'], data['issuer']),
        'award': lambda: _key(data['title']),
        'language': lambda: _key(data['name']),
    }[kind]()


def existing_keys(profile):
    """Identities of what the profile already has, per kind."""
    names = {org.pk: org.name for org in CareerOrganization.objects.filter(profile=profile)}

    def org(item, fallback=''):
        return names.get(item.organization_id, '') or getattr(item, 'organization_name', '') or fallback
    return {
        'job': {_key(item.role, org(item), item.start_year) for item in Experience.objects.filter(profile=profile)},
        'education': {_key(item.degree, org(item)) for item in Education.objects.filter(profile=profile)},
        'skill': {_key(item.name) for item in Skill.objects.filter(profile=profile)},
        'credential': {_key(item.title, org(item, item.issuer_name)) for item in Credential.objects.filter(profile=profile)},
        'award': {_key(item.title) for item in Award.objects.filter(profile=profile)},
        'language': {_key(item.name) for item in Language.objects.filter(profile=profile)},
    }


def _label(kind, data):
    if kind == 'job':
        return data['role'] or '(no title)', ' · '.join(part for part in (data['organization'], _span(data['start'], data['end'], data['is_current'])) if part)
    if kind == 'education':
        return data['degree'] or '(no qualification)', ' · '.join(part for part in (data['organization'], _span(data['start'], data['end'], data['is_current'])) if part)
    if kind == 'skill':
        return data['name'], f"Group: {data['group']}"
    if kind == 'credential':
        return data['title'] or '(no name)', ' · '.join(part for part in (data['issuer'], date_label(data['issued'])) if part)
    if kind == 'award':
        return data['title'] or '(no title)', ' · '.join(part for part in (data['issuer'], str(data['year'] or '')) if part)
    level = Language.Proficiency(data['proficiency']).label
    return data['name'], level + (f" (the file says “{data['stated']}”)" if data['stated'] and data['stated'].lower() != level.lower() else '')


def preview(profile, raw_items):
    """Items for the review table: each with its state (new, duplicate or a problem)."""
    if len(raw_items) > MAX_ITEMS:
        raise ImportFileError(f'This file has {len(raw_items)} items; at most {MAX_ITEMS} can be imported at once.')
    known = existing_keys(profile)
    seen = {kind: set() for kind in KINDS}
    result = []
    for index, raw in enumerate(raw_items):
        kind = raw['kind']
        data, problem = clean_data(kind, raw['data'])
        identity = _identity(kind, data)
        state = 'problem' if problem else 'duplicate' if identity in known[kind] or identity in seen[kind] else 'new'
        if state == 'duplicate':
            problem = 'Already in your Studio.' if identity in known[kind] else 'Appears twice in this file.'
        seen[kind].add(identity)
        title, detail = _label(kind, data)
        result.append({'key': f'{kind}-{index}', 'kind': kind, 'title': title, 'detail': detail, 'state': state, 'note': problem, 'data': data})
    return result


# --------------------------------------------------------------------------------------------------------------------
# Creating the drafts
# --------------------------------------------------------------------------------------------------------------------

class ApplyError(Exception):
    pass


def _unique_slug(model, profile, base, taken):
    stem = (slugify(base)[:100] or 'item').strip('-') or 'item'
    used = taken.setdefault(model, set(model.objects.filter(profile=profile, slug__startswith=stem).values_list('slug', flat=True)))
    slug, number = stem, 2
    while slug in used:
        slug, number = f'{stem}-{number}', number + 1
    used.add(slug)
    return slug


def _dates(prefix, value):
    value = value or {'precision': '', 'year': None, 'month': None, 'day': None}
    return {f'{prefix}_precision': value['precision'], f'{prefix}_year': value['year'], f'{prefix}_month': value['month'], f'{prefix}_day': value['day']}


@transaction.atomic
def apply_items(*, actor, profile, items):
    """Create the chosen items as drafts. All or nothing: one bad item stops the import and names the item."""
    if not isinstance(items, list) or not items or len(items) > MAX_ITEMS:
        raise ApplyError(f'Choose between 1 and {MAX_ITEMS} items.')
    taken, organizations, groups = {}, {}, {}
    for org in CareerOrganization.objects.filter(profile=profile):
        organizations.setdefault(_key(org.name), org)
    for group in SkillGroup.objects.filter(profile=profile):
        groups.setdefault(_key(group.name), group)
    positions = {'skill_group': SkillGroup.objects.filter(profile=profile).count(), 'skill': Skill.objects.filter(profile=profile).count(),
                 'award': Award.objects.filter(profile=profile).count(), 'language': Language.objects.filter(profile=profile).count()}
    counts = {kind: 0 for kind in KINDS}
    created_orgs = 0

    def organization(name):
        nonlocal created_orgs
        if not name:
            return None
        key = _key(name)
        if key not in organizations:
            # Published, like organisations made from the Studio forms: an organisation only shows through the entries
            # that use it, and those stay drafts.
            org = CareerOrganization(profile=profile, owner=actor, name=name, slug=_unique_slug(CareerOrganization, profile, name, taken), status='published')
            org.full_clean()
            org.save()
            organizations[key] = org
            created_orgs += 1
        return organizations[key]

    def group(name):
        key = _key(name)
        if key not in groups:
            positions['skill_group'] += 1
            item = SkillGroup(profile=profile, owner=actor, name=name, slug=_unique_slug(SkillGroup, profile, name, taken), position=positions['skill_group'], status='draft')
            item.full_clean()
            item.save()
            groups[key] = item
        return groups[key]

    for number, entry in enumerate(items, 1):
        kind = entry.get('kind') if isinstance(entry, dict) else None
        if kind not in KINDS:
            raise ApplyError(f'Item {number} is not something that can be imported.')
        data, problem = clean_data(kind, entry.get('data'))
        title, _ = _label(kind, data)
        if problem:
            raise ApplyError(f'“{title}”: {problem}')
        common = {'profile': profile, 'owner': actor, 'status': 'draft', 'publish_at': None}
        try:
            if kind == 'job':
                instance = Experience(**common, slug=_unique_slug(Experience, profile, f"{data['role']} {data['organization']}", taken), role=data['role'],
                                      organization=organization(data['organization']), employment_type=data['employment_type'], location=data['location'],
                                      summary=data['summary'], achievements=data['achievements'], is_current=data['is_current'],
                                      **_dates('start', data['start']), **_dates('end', data['end']))
            elif kind == 'education':
                instance = Education(**common, slug=_unique_slug(Education, profile, f"{data['degree']} {data['organization']}", taken), degree=data['degree'],
                                     field_of_study=data['field_of_study'], organization=organization(data['organization']), summary=data['summary'],
                                     is_current=data['is_current'], **_dates('start', data['start']), **_dates('end', data['end']))
            elif kind == 'skill':
                positions['skill'] += 1
                instance = Skill(**common, slug=_unique_slug(Skill, profile, data['name'], taken), name=data['name'], group=group(data['group']), position=positions['skill'])
            elif kind == 'credential':
                instance = Credential(**common, slug=_unique_slug(Credential, profile, data['title'], taken), title=data['title'], organization=organization(data['issuer']),
                                      credential_id=data['credential_id'], verification_status='unverified', verified_url=data['verified_url'],
                                      **_dates('issued', data['issued']), **_dates('expires', data['expires']))
            elif kind == 'award':
                positions['award'] += 1
                instance = Award(**common, title=data['title'], issuer=data['issuer'], year=data['year'], description=data['description'], position=positions['award'])
            else:
                positions['language'] += 1
                instance = Language(**common, name=data['name'], proficiency=data['proficiency'], position=positions['language'])
            instance.full_clean()
        except DjangoValidationError as exc:
            raise ApplyError(f'“{title}”: {"; ".join(exc.messages)}') from None
        instance.save()
        counts[kind] += 1
    return {'created': counts, 'organizations_created': created_orgs}


# --------------------------------------------------------------------------------------------------------------------
# Export
# --------------------------------------------------------------------------------------------------------------------

# Every model in the app is listed in exactly one of these (tests/test_portability.py checks it), so a new model is
# never silently left out of the backup.
EXPORT_BY_PROFILE = 'profile'          # has a direct ``profile`` foreign key
EXPORT_BY_PARENT = {                   # reached through its parent
    'SiteThemeVersion': 'theme__profile', 'ProjectSection': 'project__profile', 'ProjectMetric': 'project__profile',
    'ProjectLink': 'project__profile', 'ProjectMedia': 'project__profile', 'ArticleRevision': 'article__profile',
    'Reference': 'article__profile',
}
EXPORT_WHOLE = (MediaAsset, MediaUsage, PrivacySettings, EnquiryType)   # site-wide, one site per install
EXPORT_EXCLUDED = {
    AdminSession: 'sign-in sessions (security)', AdminTwoFactor: 'two-factor secrets (security)',
    AdminRecoveryCode: 'recovery codes (security)', AdminAuditEvent: 'the security log',
    ContentAudit: 'the edit history log', AnalyticsDaily: 'visit statistics',
    ContactMessage: 'inbox messages (only with "include messages")',
}


def export_everything(profile, *, include_messages=False):
    from django.apps import apps
    content = {}
    for model in apps.get_app_config('core').get_models():
        name = model.__name__
        if model is SiteProfile:
            rows = SiteProfile.objects.filter(pk=profile.pk)
        elif any(field.name == 'profile' and field.related_model is SiteProfile for field in model._meta.fields):
            rows = model.objects.filter(profile=profile)
        elif name in EXPORT_BY_PARENT:
            rows = model.objects.filter(**{EXPORT_BY_PARENT[name]: profile})
        elif model in EXPORT_WHOLE or (model is ContactMessage and include_messages):
            rows = model.objects.all()
        else:
            continue
        if model is ContentAudit:
            continue
        rows = list(rows.order_by('pk'))
        if rows:
            content[model._meta.label_lower] = [{'id': row['pk'], **row['fields']} for row in serialize('python', rows)]
    return {
        'format': 'personal-site-export', 'version': 1, 'exported_at': timezone.now().isoformat(),
        'profile': profile.slug, 'includes_messages': include_messages,
        'not_included': sorted(reason for model, reason in EXPORT_EXCLUDED.items() if not (model is ContactMessage and include_messages)),
        'note': 'Images stay in the media storage: "core.mediaasset" lists each one with its address.',
        'content': content,
    }


def _resume_date(prefix, item):
    precision, year, month, day = (getattr(item, f'{prefix}_{part}') for part in ('precision', 'year', 'month', 'day'))
    if not precision or not year:
        return None
    if precision == 'year':
        return f'{year:04d}'
    if precision == 'month':
        return f'{year:04d}-{month:02d}'
    return f'{year:04d}-{month:02d}-{day:02d}'


def _drop_empty(row):
    return {key: value for key, value in row.items() if value not in ('', None, [], {})}


def export_json_resume(profile, *, site_url=''):
    """The public résumé as JSON Resume: only what visitors can already see."""
    from .models import Project, SocialLink
    # Only published organisations are named, as on the public Experience page.
    organizations = {org.pk: org for org in CareerOrganization.public.filter(profile=profile)}

    def org_name(item):
        org = organizations.get(item.organization_id)
        return org.name if org else getattr(item, 'organization_name', '') or getattr(item, 'issuer_name', '')

    def org_url(item):
        org = organizations.get(item.organization_id)
        return org.website if org else ''

    groups = {}
    for skill in Skill.public.filter(profile=profile, group__status='published').select_related('group').order_by('group__position', 'position', 'name'):
        groups.setdefault(skill.group.name, []).append(skill.name)
    basics = _drop_empty({
        'name': profile.display_name, 'label': profile.headline, 'summary': profile.bio, 'url': site_url,
        'profiles': [_drop_empty({'network': link.get_platform_display(), 'username': link.handle, 'url': link.url})
                     for link in SocialLink.public.filter(profile=profile).order_by('position', 'id')],
    })
    return {
        '$schema': 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
        'basics': basics,
        'work': [_drop_empty({'name': org_name(item), 'position': item.role, 'url': org_url(item), 'location': item.location,
                              'startDate': _resume_date('start', item), 'endDate': None if item.is_current else _resume_date('end', item),
                              'summary': item.summary, 'highlights': list(item.achievements)})
                 for item in Experience.public.filter(profile=profile, is_confidential=False).order_by('-start_year', '-start_month', 'id')],
        'education': [_drop_empty({'institution': org_name(item), 'url': org_url(item), 'studyType': item.degree, 'area': item.field_of_study,
                                   'startDate': _resume_date('start', item), 'endDate': None if item.is_current else _resume_date('end', item)})
                      for item in Education.public.filter(profile=profile).order_by('-start_year', 'id')],
        'skills': [{'name': name, 'keywords': words} for name, words in groups.items()],
        'certificates': [_drop_empty({'name': item.title, 'issuer': org_name(item), 'date': _resume_date('issued', item), 'url': item.verified_url})
                         for item in Credential.public.filter(profile=profile).order_by('-issued_year', 'id')],
        'awards': [_drop_empty({'title': item.title, 'awarder': item.issuer, 'date': f'{item.year:04d}' if item.year else None, 'summary': item.description})
                   for item in Award.public.filter(profile=profile).order_by('position', 'id')],
        'languages': [{'language': item.name, 'fluency': Language.Proficiency(item.proficiency).label}
                      for item in Language.public.filter(profile=profile).order_by('position', 'id')],
        'projects': [_drop_empty({'name': item.title, 'description': getattr(item, 'summary', ''),
                                  'url': f"{site_url.rstrip('/')}/work/{item.slug}" if site_url else None})
                     for item in Project.public.filter(profile=profile).order_by('-start_year', 'id')],
        'meta': {'lastModified': timezone.now().isoformat(timespec='seconds')},
    }
