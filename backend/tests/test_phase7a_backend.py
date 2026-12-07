"""Phase 7a backend: home page copy fields (brand statement, highlights, closing line), pillars and article dates on the homepage."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.authentication import issue_token
from core.models import AdminSession, IdentitySection, ProfileSlug, SiteProfile
from tests.helpers import publish_site_settings


def _admin(owner):
    session = AdminSession.objects.create(user=owner, expires_at=timezone.now() + timedelta(days=1))
    return {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
            'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture')
class PhaseSevenABackendTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='seven-a-owner', password='fixture')
        self.now = timezone.now()
        self.profile = SiteProfile.objects.create(owner=self.owner, slug='seven-a', display_name='Fixture', headline='Headline',
                                                  status='published', publish_at=self.now - timedelta(days=1))
        ProfileSlug.objects.create(profile=self.profile, slug='seven-a')
        publish_site_settings(profile=self.profile, status='published', publish_at=self.now - timedelta(days=1))
        self.headers = _admin(self.owner)
        self.client = APIClient()

    def _patch(self, **changes):
        self.profile.refresh_from_db()
        return self.client.patch(f'/api/v1/admin/profiles/{self.profile.pk}', {'expected_revision': self.profile.revision, **changes},
                                 format='json', **self.headers)

    def test_brand_statement_accepts_three_lines_and_refuses_four(self):
        self.assertEqual(self._patch(brand_statement='One.\nTwo.\nThree.').status_code, 200)
        response = self._patch(brand_statement='One.\nTwo.\nThree.\nFour.')
        self.assertEqual(response.status_code, 400)
        self.assertIn('brand_statement', response.json()['error']['fields'])

    def test_highlights_accept_five_lines_and_refuse_six(self):
        self.assertEqual(self._patch(highlights='\n'.join(f'Fact {i}' for i in range(5))).status_code, 200)
        response = self._patch(highlights='\n'.join(f'Fact {i}' for i in range(6)))
        self.assertEqual(response.status_code, 400)
        self.assertIn('highlights', response.json()['error']['fields'])

    def test_closing_invitation_is_saved(self):
        self.assertEqual(self._patch(closing_invitation='Have a project in mind?').status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.closing_invitation, 'Have a project in mind?')

    def test_homepage_carries_pillars_highlights_and_brand_statement(self):
        self.profile.brand_statement = 'Engineer.\nWriter.'
        self.profile.highlights = 'Built three products.\n\nFounded a studio.'
        self.profile.closing_invitation = 'Let us talk.'
        self.profile.save()
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='pillar', title='Craft', body='Careful work.',
                                       slug='craft', position=0, is_private=False, status='published', publish_at=self.now - timedelta(days=1))
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='pillar', title='Draft pillar', body='Not public.',
                                       slug='draft-pillar', position=1, is_private=False, status='draft')
        data = self.client.get('/api/v1/public/homepage').json()
        self.assertEqual(data['brand_statement'], ['Engineer.', 'Writer.'])
        self.assertEqual(data['highlights'], ['Built three products.', 'Founded a studio.'])
        self.assertEqual(data['closing_invitation'], 'Let us talk.')
        self.assertEqual(data['pillars'], [{'title': 'Craft', 'body': 'Careful work.'}])

    def test_homepage_project_and_initiative_cards_carry_their_badges(self):
        from core.models import Project
        Project.objects.create(owner=self.owner, profile=self.profile, slug='team-work', title='Team work', category='Work',
                               role='Dev', featured=True, work_type='team', status='published', publish_at=self.now - timedelta(days=1))
        data = self.client.get('/api/v1/public/homepage').json()
        self.assertEqual(data['projects'][0]['work_type'], 'team')

    def test_homepage_story_excerpt_is_the_first_published_chapter(self):
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='chapter', title='Later', body='Second chapter.',
                                       slug='later', position=2, is_private=False, status='published', publish_at=self.now - timedelta(days=1))
        IdentitySection.objects.create(owner=self.owner, profile=self.profile, kind='chapter', title='Origins', body='The first chapter. It starts here.',
                                       slug='origins', position=1, is_private=False, status='published', publish_at=self.now - timedelta(days=1))
        data = self.client.get('/api/v1/public/homepage').json()
        self.assertEqual(data['story_excerpt'], 'The first chapter. It starts here.')

    def test_homepage_story_excerpt_is_empty_without_a_chapter(self):
        self.assertEqual(self.client.get('/api/v1/public/homepage').json()['story_excerpt'], '')

    def test_homepage_lists_are_empty_when_nothing_is_set(self):
        data = self.client.get('/api/v1/public/homepage').json()
        self.assertEqual(data['brand_statement'], [])
        self.assertEqual(data['highlights'], [])
        self.assertEqual(data['pillars'], [])
