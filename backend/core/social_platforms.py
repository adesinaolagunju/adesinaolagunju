"""Social platforms the Studio offers in its dropdown (phase R2).

Each entry: display name, group, the hosts a profile URL must be on (empty = any https host), and an optional URL
template that turns a handle into a profile URL. The frontend has the matching icons in ``lib/social-platforms.ts``;
``tests/test_social_platforms.py`` checks that the two lists agree.
"""
from urllib.parse import quote, urlsplit
import re

# key: (name, group, hosts, template)
PLATFORMS = {
    # Social
    'facebook': ('Facebook', 'Social', ('facebook.com', 'fb.com'), 'https://www.facebook.com/{handle}'),
    'instagram': ('Instagram', 'Social', ('instagram.com',), 'https://www.instagram.com/{handle}/'),
    'x': ('X (Twitter)', 'Social', ('x.com', 'twitter.com'), 'https://x.com/{handle}'),
    'threads': ('Threads', 'Social', ('threads.net', 'threads.com'), 'https://www.threads.net/@{handle}'),
    'tiktok': ('TikTok', 'Social', ('tiktok.com',), 'https://www.tiktok.com/@{handle}'),
    'snapchat': ('Snapchat', 'Social', ('snapchat.com',), 'https://www.snapchat.com/add/{handle}'),
    'pinterest': ('Pinterest', 'Social', ('pinterest.com',), 'https://www.pinterest.com/{handle}/'),
    'bluesky': ('Bluesky', 'Social', ('bsky.app',), 'https://bsky.app/profile/{handle}'),
    'mastodon': ('Mastodon', 'Social', (), None),
    'reddit': ('Reddit', 'Social', ('reddit.com',), 'https://www.reddit.com/user/{handle}'),
    'tumblr': ('Tumblr', 'Social', ('tumblr.com',), 'https://{handle}.tumblr.com'),
    'vk': ('VK', 'Social', ('vk.com',), 'https://vk.com/{handle}'),
    'wechat': ('WeChat', 'Social', ('wechat.com', 'weixin.qq.com'), None),
    # Professional
    'linkedin': ('LinkedIn', 'Professional', ('linkedin.com',), 'https://www.linkedin.com/in/{handle}/'),
    'upwork': ('Upwork', 'Professional', ('upwork.com',), None),
    'fiverr': ('Fiverr', 'Professional', ('fiverr.com',), 'https://www.fiverr.com/{handle}'),
    'crunchbase': ('Crunchbase', 'Professional', ('crunchbase.com',), None),
    'producthunt': ('Product Hunt', 'Professional', ('producthunt.com',), 'https://www.producthunt.com/@{handle}'),
    # Code
    'github': ('GitHub', 'Code', ('github.com',), 'https://github.com/{handle}'),
    'gitlab': ('GitLab', 'Code', ('gitlab.com',), 'https://gitlab.com/{handle}'),
    'bitbucket': ('Bitbucket', 'Code', ('bitbucket.org',), 'https://bitbucket.org/{handle}/'),
    'stackoverflow': ('Stack Overflow', 'Code', ('stackoverflow.com',), None),
    'devto': ('DEV Community', 'Code', ('dev.to',), 'https://dev.to/{handle}'),
    'hashnode': ('Hashnode', 'Code', ('hashnode.com', 'hashnode.dev'), 'https://hashnode.com/@{handle}'),
    'codepen': ('CodePen', 'Code', ('codepen.io',), 'https://codepen.io/{handle}'),
    'kaggle': ('Kaggle', 'Code', ('kaggle.com',), 'https://www.kaggle.com/{handle}'),
    'leetcode': ('LeetCode', 'Code', ('leetcode.com',), 'https://leetcode.com/u/{handle}/'),
    'hackerrank': ('HackerRank', 'Code', ('hackerrank.com',), 'https://www.hackerrank.com/profile/{handle}'),
    'codewars': ('Codewars', 'Code', ('codewars.com',), 'https://www.codewars.com/users/{handle}'),
    'huggingface': ('Hugging Face', 'Code', ('huggingface.co',), 'https://huggingface.co/{handle}'),
    'npm': ('npm', 'Code', ('npmjs.com',), 'https://www.npmjs.com/~{handle}'),
    'pypi': ('PyPI', 'Code', ('pypi.org',), 'https://pypi.org/user/{handle}/'),
    'replit': ('Replit', 'Code', ('replit.com',), 'https://replit.com/@{handle}'),
    # Creative
    'behance': ('Behance', 'Creative', ('behance.net',), 'https://www.behance.net/{handle}'),
    'dribbble': ('Dribbble', 'Creative', ('dribbble.com',), 'https://dribbble.com/{handle}'),
    'figma': ('Figma Community', 'Creative', ('figma.com',), 'https://www.figma.com/@{handle}'),
    'artstation': ('ArtStation', 'Creative', ('artstation.com',), 'https://www.artstation.com/{handle}'),
    'unsplash': ('Unsplash', 'Creative', ('unsplash.com',), 'https://unsplash.com/@{handle}'),
    'flickr': ('Flickr', 'Creative', ('flickr.com',), 'https://www.flickr.com/people/{handle}/'),
    # Writing
    'medium': ('Medium', 'Writing', ('medium.com',), 'https://medium.com/@{handle}'),
    'substack': ('Substack', 'Writing', ('substack.com',), 'https://{handle}.substack.com'),
    'wordpress': ('WordPress', 'Writing', (), None),
    'ghost': ('Ghost', 'Writing', (), None),
    'blogger': ('Blogger', 'Writing', ('blogspot.com', 'blogger.com'), 'https://{handle}.blogspot.com'),
    'quora': ('Quora', 'Writing', ('quora.com',), 'https://www.quora.com/profile/{handle}'),
    'goodreads': ('Goodreads', 'Writing', ('goodreads.com',), None),
    # Video
    'youtube': ('YouTube', 'Video', ('youtube.com', 'youtu.be'), 'https://www.youtube.com/@{handle}'),
    'vimeo': ('Vimeo', 'Video', ('vimeo.com',), 'https://vimeo.com/{handle}'),
    'twitch': ('Twitch', 'Video', ('twitch.tv',), 'https://www.twitch.tv/{handle}'),
    # Audio
    'spotify': ('Spotify', 'Audio', ('spotify.com',), None),
    'applepodcasts': ('Apple Podcasts', 'Audio', ('podcasts.apple.com',), None),
    'soundcloud': ('SoundCloud', 'Audio', ('soundcloud.com',), 'https://soundcloud.com/{handle}'),
    'audiomack': ('Audiomack', 'Audio', ('audiomack.com',), 'https://audiomack.com/{handle}'),
    'boomplay': ('Boomplay', 'Audio', ('boomplay.com', 'boomplaymusic.com'), None),
    # Messaging
    'whatsapp_channel': ('WhatsApp Channel', 'Messaging', ('whatsapp.com',), None),
    'telegram': ('Telegram', 'Messaging', ('t.me', 'telegram.me'), 'https://t.me/{handle}'),
    'discord': ('Discord', 'Messaging', ('discord.gg', 'discord.com'), None),
    'slack': ('Slack', 'Messaging', ('slack.com',), None),
    'signal': ('Signal', 'Messaging', ('signal.me', 'signal.group'), None),
    'messenger': ('Messenger', 'Messaging', ('m.me', 'messenger.com'), 'https://m.me/{handle}'),
    # Academic
    'googlescholar': ('Google Scholar', 'Academic', ('scholar.google.com',), None),
    'orcid': ('ORCID', 'Academic', ('orcid.org',), 'https://orcid.org/{handle}'),
    'researchgate': ('ResearchGate', 'Academic', ('researchgate.net',), 'https://www.researchgate.net/profile/{handle}'),
    'academia': ('Academia.edu', 'Academic', ('academia.edu',), None),
    # Support and payments
    'patreon': ('Patreon', 'Support', ('patreon.com',), 'https://www.patreon.com/{handle}'),
    'buymeacoffee': ('Buy Me a Coffee', 'Support', ('buymeacoffee.com',), 'https://buymeacoffee.com/{handle}'),
    'kofi': ('Ko-fi', 'Support', ('ko-fi.com',), 'https://ko-fi.com/{handle}'),
    'gumroad': ('Gumroad', 'Support', ('gumroad.com',), 'https://{handle}.gumroad.com'),
    'selar': ('Selar', 'Support', ('selar.co', 'selar.com'), 'https://selar.co/m/{handle}'),
    'paystack': ('Paystack page', 'Support', ('paystack.com', 'paystack.shop'), None),
    # Booking and links
    'calendly': ('Calendly', 'Booking', ('calendly.com',), 'https://calendly.com/{handle}'),
    'caldotcom': ('Cal.com', 'Booking', ('cal.com',), 'https://cal.com/{handle}'),
    'linktree': ('Linktree', 'Links', ('linktr.ee',), 'https://linktr.ee/{handle}'),
    # Other
    'website': ('Website', 'Other', (), None),
    'blog': ('Blog', 'Other', (), None),
    'rss': ('RSS feed', 'Other', (), None),
    'other': ('Other link', 'Other', (), None),
}

CHOICES = [(key, value[0]) for key, value in PLATFORMS.items()]
HANDLE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$')


def host_matches(host, hosts):
    host = (host or '').lower().rstrip('.')
    return any(host == allowed or host.endswith('.' + allowed) for allowed in hosts)


def guess_platform(url):
    """The platform whose hosts match ``url``; ``website`` when none does."""
    try:
        host = urlsplit(url).hostname or ''
    except ValueError:
        return 'website'
    for key, (_name, _group, hosts, _template) in PLATFORMS.items():
        if hosts and host_matches(host, hosts):
            return key
    return 'website'


def url_from_handle(platform, handle):
    """``(url, error)``. A leading @ is ignored."""
    template = PLATFORMS.get(platform, (None, None, (), None))[3]
    handle = (handle or '').strip().lstrip('@')
    if not template:
        return None, 'This platform needs the full profile address (https://…).'
    if not HANDLE.match(handle):
        return None, 'Use letters, numbers, dots, hyphens or underscores.'
    return template.format(handle=quote(handle, safe='._-')), None


def url_error(platform, url):
    """A message when ``url`` is not acceptable for ``platform``; None when it is."""
    try:
        parsed = urlsplit(url)
    except ValueError:
        return 'Enter a valid address.'
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
        return 'Enter a valid http or https address.'
    hosts = PLATFORMS[platform][2]
    if hosts and not host_matches(parsed.hostname, hosts):
        return f'This is not a {PLATFORMS[platform][0]} address (expected {", ".join(hosts)}).'
    return None


def catalogue():
    """The dropdown data for the Studio."""
    return [{'key': key, 'name': name, 'group': group, 'hosts': list(hosts), 'handle_template': template}
            for key, (name, group, hosts, template) in PLATFORMS.items()]
