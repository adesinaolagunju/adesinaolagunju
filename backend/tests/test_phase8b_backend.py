"""Phase 8b: the structured-data payloads (verified credentials, shown location, programme initiative)."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Credential, Initiative, Programme, SiteProfile
from tests.helpers import publish_site_settings


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='fixture', PUBLIC_SITE_URL='https://fixture.example')
class StructuredDataPayloadTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='eight-b-owner', password='fixture')
        self.past = timezone.now() - timedelta(days=2)
        self.public = {'owner': self.owner, 'status': 'published', 'publish_at': self.past}
        self.profile = SiteProfile.objects.create(slug='eight-b', display_name='Fixture', headline='Fixture headline',
                                                  bio='Fixture bio.', **self.public)
        self.settings = publish_site_settings(profile=self.profile, location='Fixture City', show_location=False,
                                              **self.public)

    def identity(self):
        response = APIClient().get('/api/v1/public/structured-identity/eight-b')
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_only_verified_credentials_are_listed_with_their_verification_url(self):
        Credential.objects.create(profile=self.profile, slug='verified', title='Verified cert', issued_precision='year',
                                  issued_year=2020, verification_status='verified',
                                  verified_url='https://example.org/verify/1', **self.public)
        Credential.objects.create(profile=self.profile, slug='claimed', title='Claimed cert', issued_precision='year',
                                  issued_year=2020, verification_status='unverified',
                                  verified_url='https://example.org/verify/2', **self.public)
        credentials = self.identity()['credentials']
        self.assertEqual(credentials, [{'name': 'Verified cert', 'issuer': None, 'slug': 'verified',
                                        'url': 'https://example.org/verify/1'}])
        self.assertNotIn('Claimed cert', str(credentials))

    def test_location_is_published_only_when_the_owner_shows_it(self):
        self.assertEqual(self.identity()['location'], '')
        self.settings.show_location = True
        self.settings.save()
        self.assertEqual(self.identity()['location'], 'Fixture City')

    def test_a_programme_carries_its_published_initiative(self):
        initiative = Initiative.objects.create(profile=self.profile, slug='lab', title='Fixture lab',
                                               description='Fixture description.', **self.public)
        Programme.objects.create(profile=self.profile, slug='course', title='Fixture course', initiative=initiative,
                                 description='Fixture course description.', **self.public)
        items = APIClient().get('/api/v1/public/professional/programmes').json()['results']
        self.assertEqual(items[0]['initiative'], {'slug': 'lab', 'title': 'Fixture lab'})
