"""Validate discovery against a running isolated localhost fixture stack."""
import json
import os
from urllib.parse import urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree

origin = os.environ['DISCOVERY_TEST_ORIGIN'].rstrip('/')
assert urlsplit(origin).hostname in ('localhost', '127.0.0.1', '::1')


def fetch(path):
    with urlopen(origin + path, timeout=20) as response:
        return response.headers.get_content_type(), response.read().decode()


kind, index = fetch('/sitemap.xml')
assert kind == 'application/xml'
root = ElementTree.fromstring(index)
assert root.tag.endswith('sitemapindex')
locations = [item.text for item in root.findall('.//{*}loc')]
assert len(locations) == 4
for url in locations:
    content_type, body = fetch(urlsplit(url).path)
    assert content_type == 'application/xml'
    assert ElementTree.fromstring(body).tag.endswith('urlset')
kind, rss = fetch('/feed.xml')
assert kind == 'application/rss+xml'
rss_root = ElementTree.fromstring(rss)
assert rss_root.find('./channel/item/title').text == 'Fixture article'
kind, feed = fetch('/feed.json')
assert kind == 'application/feed+json'
data = json.loads(feed)
assert data['version'].endswith('/1.1')
assert data['items'][0]['title'] == 'Fixture article'
assert urlsplit(data['items'][0]['url']).scheme == 'https'
for path in ('/llms.txt', '/llms-full.txt'):
    kind, body = fetch(path)
    assert kind == 'text/plain' and '# Fixture' in body
kind, page = fetch('/knowledge')
assert kind == 'text/html' and 'Fixture article' in page
kind, robots = fetch('/robots.txt')
assert kind == 'text/plain'
assert 'OAI-SearchBot' in robots and 'Claude-SearchBot' in robots and 'Disallow: /admin' in robots
assert 'Private draft' not in (index + rss + feed + page)
print('Sitemap index and segments, RSS XML, JSON Feed, knowledge, llms files, robots and fixture links passed.')
