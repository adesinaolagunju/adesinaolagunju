"""Optional sections (phase R10): which ones the owner has switched on. All start off."""
FEATURES = {
    'testimonials': ('Testimonials', 'Quotes from clients, colleagues and students on the home page, services and case studies.'),
    'service_pricing': ('Service prices', 'A starting price ("From ₦… / $…") or "Contact for a quote" on each service.'),
    'links_page': ('Links page', 'A /links page with big buttons and your social icons, for your Instagram or TikTok bio.'),
    # Phase R10 part 2.
    'faq': ('FAQ', 'Questions and answers on the Services and Contact pages.'),
    'awards': ('Awards', 'Awards and honours on the Experience page.'),
    'languages': ('Languages', 'The languages you speak, on the Experience page.'),
    # Phase R10 part 3.
    'speaking_page': ('Speaking page', 'A /speaking page with your topics, past talks and an "Invite me to speak" button.'),
    'library': ('Library page', 'A /library page with the books you are reading, have read and recommend, and favourite quotes.'),
}


def features_for(profile):
    from .models import SiteFeatures
    row = SiteFeatures.objects.filter(profile=profile).first()
    return {key: bool(getattr(row, key)) if row else False for key in FEATURES}
