from datetime import timedelta
from unittest.mock import patch
import io
import json

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.models import AdminSession, MediaAsset, MediaUsage, NewsletterCampaign, NewsletterSubscriber
from core.newsletter_campaigns import activate, claim_one, process_claim


@override_settings(ALLOWED_HOSTS=['testserver'], NEWSLETTER_ENABLED=True, NEWSLETTER_CAMPAIGNS_ENABLED=True,
                   NEWSLETTER_SITE_URL='https://fixture.example', NEWSLETTER_PRIVACY_URL='https://fixture.example/privacy', NEWSLETTER_PRIVACY_POLICY_VERSION='fixture-v1',
                   NEWSLETTER_SENDER_NAME='Fixture sender', NEWSLETTER_MAILING_ADDRESS='Fixture address',
                   RESEND_API_KEY='fixture-key', DEFAULT_FROM_EMAIL='sender@example.com', CLOUDINARY_CLOUD_NAME='test-cloud')
class NewsletterRichTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser(username='editor', password='fixture')
        session = AdminSession.objects.create(user=self.user, expires_at=timezone.now() + timedelta(days=1))
        self.auth = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                     'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.path = '/api/v1/admin/newsletter/campaigns'
        self.document = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
            {'type': 'text', 'text': 'Fixture <script>', 'marks': [{'type': 'bold'}]}]}]}
        self.payload = {'title': 'Fixture', 'subject': 'Subject', 'preview_text': 'Preheader',
                        'body': '', 'rich_body': self.document}

    def post(self, path, data):
        return self.client.post(path, data, content_type='application/json', **self.auth)

    def test_create_preview_conflict_duplicate_and_delete(self):
        self.assertEqual(self.client.get(self.path).status_code, 403)
        created = self.post(self.path, self.payload)
        self.assertEqual(created.status_code, 201)
        pk = created.json()['id']
        path = f'{self.path}/{pk}'
        preview = self.client.get(path + '/action', **self.auth).json()['preview']
        self.assertIn('<strong>', preview['html'])
        self.assertIn('&lt;script&gt;', preview['html'])
        self.assertIn('Preheader', preview['html'])
        self.assertIn('Fixture <script>', preview['text'])
        update = self.client.patch(path, {**self.payload, 'expected_revision': 1}, content_type='application/json', **self.auth)
        self.assertEqual(update.json()['revision'], 2)
        self.assertEqual(self.client.patch(path, {**self.payload, 'expected_revision': 1}, content_type='application/json', **self.auth).status_code, 409)
        duplicate = self.post(path + '/action', {'action': 'duplicate', 'confirm': True})
        copy = NewsletterCampaign.objects.get(pk=duplicate.json()['id'])
        self.assertEqual(copy.rich_body, NewsletterCampaign.objects.get(pk=pk).rich_body)
        self.assertFalse(copy.deliveries.exists())
        self.assertEqual(self.client.delete(path, {'confirm': True}, content_type='application/json', **self.auth).status_code, 204)

    def test_reject_unsafe_link_and_unsupported_embed(self):
        bad = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
            {'type': 'text', 'text': 'Click', 'marks': [{'type': 'link', 'attrs': {'href': 'javascript:alert(1)'}}]}]}]}
        self.assertEqual(self.post(self.path, {**self.payload, 'rich_body': bad}).status_code, 400)
        self.assertEqual(self.post(self.path, {**self.payload, 'rich_body': {'type': 'doc', 'content': [{'type': 'youtubeVideo'}]}}).status_code, 400)

    def test_registered_image_and_cover_are_canonicalized(self):
        asset = MediaAsset.objects.create(owner=self.user, public_id='personal-brand/media/' + 'a' * 32,
            resource_type='image', width=1200, height=800, format='png', size=100, alt='Fixture',
            visibility='public', checksum='a' * 64, upload_status='ready')
        document = {'type': 'doc', 'content': [{'type': 'image', 'attrs': {
            'assetId': asset.pk, 'src': 'https://untrusted.example/x.png', 'alt': 'Inline image'}}]}
        response = self.post(self.path, {**self.payload, 'rich_body': document, 'cover_asset_id': asset.pk, 'cover_alt': 'Cover'})
        self.assertEqual(response.status_code, 201, response.content)
        pk = response.json()['id']
        preview = self.client.get(f'{self.path}/{pk}/action', **self.auth).json()['preview']['html']
        self.assertIn('res.cloudinary.com/test-cloud/', preview)
        self.assertNotIn('untrusted.example', preview)
        self.assertIn('alt="Cover"', preview)
        self.assertEqual(MediaUsage.objects.filter(content_type='core.newslettercampaign', object_id=pk).count(), 2)

    @patch('core.newsletter_provider.urllib.request.urlopen')
    def test_snapshot_freezes_sender_and_content(self, provider):
        provider.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture"}')
        created = self.post(self.path, self.payload)
        pk = created.json()['id']
        NewsletterSubscriber.objects.create(email='visitor@example.com', status='confirmed')
        activate(pk, 1)
        with override_settings(NEWSLETTER_SENDER_NAME='Changed', DEFAULT_FROM_EMAIL='changed@example.com',
                               NEWSLETTER_MAILING_ADDRESS='Changed address', NEWSLETTER_PRIVACY_URL='https://changed.example'):
            self.assertEqual(process_claim(*claim_one()), 'accepted')
        sent = json.loads(provider.call_args.args[0].data)
        self.assertEqual(sent['from'], 'sender@example.com')
        self.assertIn('Fixture sender', sent['html'])
        self.assertIn('Preheader', sent['html'])
        self.assertNotIn('Changed address', sent['html'])
        self.assertEqual(self.client.delete(f'{self.path}/{pk}', {'confirm': True}, content_type='application/json', **self.auth).status_code, 409)
