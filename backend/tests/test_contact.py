import io
import json
import uuid
from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.models import AdminSession, ContactMessage


@override_settings(ALLOWED_HOSTS=['testserver'], RESEND_API_KEY='fixture-key', DEFAULT_FROM_EMAIL='sender@example.com',
                   CONTACT_RECEIVER_EMAIL='recipient@example.com')
class ContactTests(TestCase):
    def setUp(self):
        cache.clear()
        self.owner = get_user_model().objects.create_superuser(username='contact-owner', password='fixture')
        session = AdminSession.objects.create(user=self.owner, expires_at=timezone.now() + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.data = {'submission_key': str(uuid.uuid4()), 'name': 'Fixture sender', 'email': 'visitor@example.com',
                     'subject': 'Fixture subject', 'message': 'Illustrative fixture message.', 'consent': True, 'website': ''}

    def submit(self, data):
        return self.client.post('/api/v1/public/contact', data, content_type='application/json')

    @patch('core.contact_views.urllib.request.urlopen')
    def test_success_duplicate_and_safe_provider_headers(self, send):
        send.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture-delivery"}')
        self.assertEqual(self.submit(self.data).status_code, 202)
        self.assertEqual(self.submit(self.data).status_code, 202)
        self.assertEqual(ContactMessage.objects.count(), 1)
        self.assertEqual(send.call_count, 1)
        request = send.call_args.args[0]
        self.assertEqual(request.get_header('Idempotency-key'), 'contact/' + self.data['submission_key'])
        self.assertEqual(json.loads(request.data)['reply_to'], self.data['email'])
        self.assertEqual(ContactMessage.objects.get().delivery_state, 'sent')

    @patch('core.contact_views.urllib.request.urlopen')
    def test_outage_persists_and_retry(self, send):
        send.side_effect = OSError('provider unavailable')
        self.assertEqual(self.submit(self.data).status_code, 202)
        item = ContactMessage.objects.get()
        self.assertEqual(item.delivery_state, 'failed')
        send.side_effect = None
        send.return_value.__enter__.return_value = io.BytesIO(b'{"id":"fixture-delivery"}')
        response = self.client.post(f'/api/v1/admin/contact/messages/{item.pk}/retry', {}, content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.delivery_state, 'sent')
        self.assertEqual(send.call_count, 2)

    @patch('core.contact_views.urllib.request.urlopen')
    def test_invalid_abuse_and_inbox_permissions(self, send):
        for values in ({'email': 'invalid'}, {'consent': False}, {'subject': 'x\r\nBcc: spam@example.com'}, {'message': 'short'}):
            self.assertEqual(self.submit({**self.data, **values}).status_code, 400)
        self.assertEqual(self.submit({**self.data, 'website': 'spam'}).status_code, 202)
        self.assertEqual(ContactMessage.objects.count(), 0)
        send.assert_not_called()
        self.assertEqual(self.submit(self.data).status_code, 429)
        self.assertEqual(self.client.get('/api/v1/admin/contact/messages').status_code, 403)
        cache.clear()
        self.assertEqual(self.client.get('/api/v1/public/contact').status_code, 405)

    @patch('core.contact_views.urllib.request.urlopen')
    def test_admin_archive_and_confirmed_delete(self, send):
        send.side_effect = OSError()
        self.submit(self.data)
        item = ContactMessage.objects.get()
        path = f'/api/v1/admin/contact/messages/{item.pk}'
        self.assertEqual(self.client.patch(path, {'status': 'archived'}, content_type='application/json', **self.headers).status_code, 200)
        self.assertEqual(self.client.delete(path, {}, content_type='application/json', **self.headers).status_code, 400)
        self.assertEqual(self.client.delete(path, {'confirm': True}, content_type='application/json', **self.headers).status_code, 204)
