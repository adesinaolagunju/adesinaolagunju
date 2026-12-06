"""Read-only preview of migration 0029 (simplify publishing).

Run this against the database BEFORE migrating. It writes nothing. It prints the rows that
migration 0029 would change, and the rows that become public only because the site-settings
gate is removed. Review the output with the owner before deploying.

Usage:
    python manage.py report_visibility_migration
"""
from django.core.management.base import BaseCommand
from django.db import connection
from django.utils import timezone

# (table, profile expression, title column hint). Profile expression is None where the row is
# not gated by a profile. SiteProfile and SiteSettings are the roots and are reported as-is.
TABLES = [
    ('core_siteprofile', None),
    ('core_sitesettings', None),
    ('core_sociallink', 't.profile_id'),
    ('core_identitysection', 't.profile_id'),
    ('core_careerorganization', 't.profile_id'),
    ('core_education', 't.profile_id'),
    ('core_experience', 't.profile_id'),
    ('core_skillgroup', 't.profile_id'),
    ('core_skill', 't.profile_id'),
    ('core_credential', 't.profile_id'),
    ('core_technology', 't.profile_id'),
    ('core_project', 't.profile_id'),
    ('core_projectsection', '(SELECT p.profile_id FROM core_project p WHERE p.id = t.project_id)'),
    ('core_category', 't.profile_id'),
    ('core_tag', 't.profile_id'),
    ('core_article', 't.profile_id'),
    ('core_album', 't.profile_id'),
    ('core_gallerycategory', 't.profile_id'),
    ('core_gallerytag', 't.profile_id'),
    ('core_galleryentry', 't.profile_id'),
    ('core_initiative', 't.profile_id'),
    ('core_programme', 't.profile_id'),
    ('core_teachingresource', 't.profile_id'),
    ('core_speakingevent', 't.profile_id'),
    ('core_mediaappearance', 't.profile_id'),
    ('core_influence', 't.profile_id'),
    ('core_service', 't.profile_id'),
]
TITLE_COLUMNS = ('title', 'name', 'label', 'slug', 'display_name')
HIDE_FLAGS = ('is_private', 'is_confidential')


def _columns(cursor, table):
    cursor.execute("SELECT column_name FROM information_schema.columns WHERE table_name = %s", [table])
    return {row[0] for row in cursor.fetchall()}


class Command(BaseCommand):
    help = 'Read-only: show what migration 0029 would change. Writes nothing.'

    def handle(self, *args, **options):
        now = timezone.now()
        with connection.cursor() as cursor:
            if 'approved' not in _columns(cursor, 'core_siteprofile'):
                self.stdout.write('The approved column is already gone: migration 0029 has been applied. Nothing to report.')
                return
            self.stdout.write(f'Reference time (now): {now.isoformat()}')
            totals = {'a': 0, 'a2': 0, 'b': 0, 'c': 0}
            for table, parent in TABLES:
                cols = _columns(cursor, table)
                title = next((c for c in TITLE_COLUMNS if c in cols), None)
                select = f"t.id{', t.' + title if title else ''}"
                counts = {}
                # (a) published but not approved -> draft
                counts['a'] = self._rows(cursor, f"SELECT {select} FROM {table} t WHERE t.status = 'published' AND t.approved = false",
                                         table, '(a) published but not approved -> draft', title)
                totals['a'] += counts['a']
                # (a2) gallery entries without consent -> draft
                if table == 'core_galleryentry':
                    counts['a2'] = self._rows(cursor, f"SELECT {select} FROM {table} t WHERE t.status = 'published' AND t.consent = false",
                                              table, '(a2) gallery entry without consent -> draft', title)
                    totals['a2'] += counts['a2']
                # (b) published, approved, no publish time -> publish_at = updated_at
                if 'publish_at' in cols:
                    counts['b'] = self._rows(cursor, f"SELECT {select} FROM {table} t WHERE t.status = 'published' AND t.approved = true AND t.publish_at IS NULL",
                                             table, '(b) published, approved, no time -> publish_at = updated_at', title)
                    totals['b'] += counts['b']
                # (c) newly public only because the site-settings gate is removed
                if parent and 'publish_at' in cols:
                    flags = ''.join(f" AND NOT COALESCE(t.{flag}, false)" for flag in HIDE_FLAGS if flag in cols)
                    consent = ' AND t.consent = true' if 'consent' in cols else ''
                    sql = f"""
                        SELECT {select} FROM {table} t
                        WHERE t.status = 'published' AND t.approved = true
                          AND (t.publish_at IS NULL OR t.publish_at <= %s)
                          AND EXISTS (SELECT 1 FROM core_siteprofile sp WHERE sp.id = {parent}
                                      AND sp.status = 'published' AND sp.approved = true AND sp.publish_at <= %s)
                          AND NOT EXISTS (SELECT 1 FROM core_sitesettings ss WHERE ss.profile_id = {parent}
                                          AND ss.status = 'published' AND ss.approved = true AND ss.publish_at <= %s)
                          {flags}{consent}
                    """
                    counts['c'] = self._rows(cursor, sql, table, '(c) becomes PUBLIC when site settings stop gating', title,
                                             params=[now, now, now])
                    totals['c'] += counts['c']
            self.stdout.write('\nTotals: ' + ', '.join(f'{key}={value}' for key, value in totals.items()))
            self.stdout.write('Nothing was written. (c) is an estimate: it checks the profile gate, the settings gate and the '
                              'is_private/is_confidential/consent flags, not per-model media rules.')

    def _rows(self, cursor, sql, table, heading, title, params=None):
        cursor.execute(sql, params or [])
        rows = cursor.fetchall()
        if rows:
            self.stdout.write(f'\n{table}: {heading}: {len(rows)}')
            for row in rows:
                label = f' {row[1]!r}' if title and len(row) > 1 else ''
                self.stdout.write(f'  id={row[0]}{label}')
        return len(rows)
