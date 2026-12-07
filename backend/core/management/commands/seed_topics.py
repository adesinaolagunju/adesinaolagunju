"""Create the six brand-pillar topics as DRAFTS (idempotent). The owner reviews and publishes them in Studio.

Usage:
    python manage.py seed_topics                       # the only SiteProfile in the database
    python manage.py seed_topics --profile-slug <slug> # when there is more than one profile

Existing topics with the same slug are left untouched: name, description and status are not overwritten.
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from config.db_guard import check_local_database_host
from core.models import Category, SiteProfile

TOPICS = [
    {
        'slug': 'pan-africanism',
        'name': 'Pan-Africanism and African Unity',
        'description': 'Africa as one political and intellectual project: unity, sovereignty and the continent '
                       'speaking for itself.',
        'position': 1,
    },
    {
        'slug': 'african-history',
        'name': 'African History, Identity and Cultural Heritage',
        'description': 'The continent’s histories, languages, arts and identities, told from within.',
        'position': 2,
    },
    {
        'slug': 'technology-ai',
        'name': 'Technology, Artificial Intelligence and Innovation',
        'description': 'Building and governing technology for African contexts, including artificial intelligence.',
        'position': 3,
    },
    {
        'slug': 'education',
        'name': 'Education and Intellectual Independence',
        'description': 'Schooling, scholarship and the capacity to think for oneself.',
        'position': 4,
    },
    {
        'slug': 'economics-governance',
        'name': 'African Economics, Governance and Global Affairs',
        'description': 'Economies, public institutions and the continent’s place in global affairs.',
        'position': 5,
    },
    {
        'slug': 'entrepreneurship-leadership',
        'name': 'Entrepreneurship, Leadership and Institution Building',
        'description': 'Enterprises, leaders and the institutions that outlast them.',
        'position': 6,
    },
]


class Command(BaseCommand):
    help = 'Create the six brand-pillar topics as drafts if they do not exist.'

    def add_arguments(self, parser):
        parser.add_argument('--profile-slug', default='', help='Profile to attach the topics to.')

    def handle(self, *args, **options):
        # Development seed: refuse a non-local database before writing anything.
        check_local_database_host(settings.DATABASES['default'].get('HOST'))
        profiles = SiteProfile.objects.all()
        if options['profile_slug']:
            profile = profiles.filter(slug=options['profile_slug']).first()
        else:
            count = profiles.count()
            profile = profiles.first() if count == 1 else None
            if count > 1:
                raise CommandError('More than one profile exists: pass --profile-slug.')
        if profile is None:
            raise CommandError('No matching profile exists.')

        created = 0
        for topic in TOPICS:
            _item, was_created = Category.objects.get_or_create(
                profile=profile, slug=topic['slug'],
                defaults={'owner': profile.owner, 'name': topic['name'], 'description': topic['description'],
                          'position': topic['position'], 'status': 'draft'},
            )
            if was_created:
                created += 1
        self.stdout.write(f'Topics created as drafts: {created}; already present: {len(TOPICS) - created}.')
