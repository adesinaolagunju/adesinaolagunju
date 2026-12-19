"""Phase R9: the case-study preview in the Studio shows what the public page will show once the project is live."""
from tests import test_portfolio


class EditorPreviewTests(test_portfolio.PortfolioTests):
    """Reuses the portfolio test helpers; the inherited tests are switched off below so they run once, in their module."""

    def test_draft_project_preview_hides_draft_sections_unapproved_metrics_and_private_links(self):
        item = self.project('draft-preview', published=False, sections=[
            {'kind': 'problem', 'slug': 'problem', 'title': 'Problem', 'body': 'Shown.', 'position': 0, **self.published},
            {'kind': 'solution', 'slug': 'solution', 'title': 'Solution', 'body': 'Hidden draft.', 'position': 1, 'status': 'draft'},
        ], metrics=[
            {'label': 'Approved', 'value': '2x', 'evidence_note': 'Logs.', 'claim_approved': True, 'position': 0},
            {'label': 'Unapproved', 'value': '9x', 'evidence_note': '', 'claim_approved': False, 'position': 1},
        ], links=[
            {'label': 'Site', 'url': 'https://example.com/', 'kind': 'demo', 'is_public': True, 'position': 0},
            {'label': 'Internal', 'url': 'https://example.com/internal', 'kind': 'other', 'is_public': False, 'position': 1},
        ], meta_description='Search text.')
        response = self.client.get(f'{self.admin_path}/projects/{item["id"]}/preview', **self.headers)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        data = response.json()
        self.assertEqual(data['status'], 'draft')
        self.assertEqual([section['title'] for section in data['sections']], ['Problem'])
        self.assertEqual([metric['label'] for metric in data['metrics']], ['Approved'])
        self.assertEqual([link['label'] for link in data['links']], ['Site'])
        self.assertEqual(data['meta_description'], 'Search text.')
        self.assertIn('work_type', data)

    def test_preview_needs_a_session(self):
        item = self.project('needs-session', published=False)
        self.assertIn(self.client.get(f'{self.admin_path}/projects/{item["id"]}/preview').status_code, (401, 403))


for _name in [name for name in vars(test_portfolio.PortfolioTests) if name.startswith('test_')]:
    setattr(EditorPreviewTests, _name, None)
