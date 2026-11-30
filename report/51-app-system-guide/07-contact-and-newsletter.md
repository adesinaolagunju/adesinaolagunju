# Contact messages and the newsletter

## Part 1: contact messages

### For a visitor

1. Open `/contact`.
2. Enter name, email, subject, message, and tick the consent box.
3. Submit.

The page may also show an approved contact email, WhatsApp number, and social links, if the owner configured them.

### What happens behind the scenes

1. The form submits to the site’s own server, not directly to the database.
2. The server checks the request origin, content type, and size.
3. Django validates the fields, consent, and a hidden anti-spam trap.
4. The message is **saved first**.
5. Then an email notification is attempted.

A submission key prevents accidental duplicates: sending the same form twice does not create two messages.

The message is private. It is never exposed by a public read endpoint.

### For the owner: the inbox

Open **Inbox** in the Studio.

- Read messages.
- Mark them read.
- Archive them.
- Explicitly delete them when appropriate.
- Retry a failed notification.

Retry rules:

- retries are allowed within about 23 hours of the first attempt;
- the same provider key is reused to avoid duplicate emails;
- after that window, automatic retry is refused, and the owner must handle it manually.

**Important:** “sent” means the email provider **accepted** the message. It does not prove it reached an inbox. Check the provider dashboard and the actual mailbox when delivery matters.

### Before contact email can work

The owner must configure:

- provider API key;
- verified sender address;
- receiver address.

No live test email should be sent without owner approval.

---

## Part 2: the newsletter

The newsletter is **off by default**. It stays unavailable until the owner completes the activation checklist.

### For a visitor

1. Open `/newsletter`.
2. Enter an email address.
3. Read and accept the privacy notice.
4. Submit.
5. Open the confirmation email and confirm.
6. Later, unsubscribe at any time.

This is called **double opt-in**: a subscription only becomes active after the visitor confirms by email. Confirmation and unsubscribe links use one-time tokens. Compatible email clients can also use one-click unsubscribe.

### For the owner: subscriber management

Open **Newsletter** in the Studio. The area includes:

- **Subscribers** — search, inspect, export (bounded CSV), and manage individual records.
- **Campaigns** — create, edit, test, and send newsletters.
- **Delivery reports** — see accepted, failed, and uncertain deliveries.
- **Settings** — configuration status and campaign defaults.
- **Suppression** — the “do not email” list. Suppressed addresses are never sent to.

Subscriber states are not all the same. A pending subscriber has not confirmed. A confirmed subscriber opted in. A suppressed address must not be emailed, even if it appears elsewhere.

### Campaign workflow

1. Create a campaign.
2. Write the content in the editor.
3. Preview and test-send only to the approved test inboxes.
4. Review the recipient count carefully.
5. Send.
6. Monitor delivery reports.

Provider outcomes:

- rate limiting (429) is retryable within a bounded window;
- most other client errors are terminal;
- server errors, network failures, and unclear responses are **uncertain** and are never replayed automatically;
- interrupted workers and expired leases become uncertain, not accepted;
- manual retry is limited to definitive provider rejections inside the safe window.

### Activation checklist (in plain terms)

Before the public form or any real campaign is enabled:

1. Verify the sending domain with the email provider.
2. Publish an approved privacy notice and a physical mailing address.
3. Supply all provider and newsletter settings privately.
4. Confirm the correct database and a fresh backup.
5. Run the configuration check and migration plan.
6. Run the newsletter workers in dry-run mode, then under supervision.
7. Send one approved test email and confirm it in the actual inbox.
8. Enable public subscription.
9. Enable campaigns only when ready to broadcast.
10. Keep live delivery disabled until all of the above is approved.

### Emergency stop

To stop newsletter activity:

1. Turn off newsletter, campaign, and test-send switches in the environment.
2. Restart/redeploy so the change takes effect.
3. Pause the workers.
4. Do not delete subscribers or suppressions during an incident.
5. Remember that already-accepted messages cannot be recalled.

### What is not included

- No purchase of email lists.
- No automatic re-send of uncertain deliveries.
- No guarantee of inbox placement.
- No live email was sent during development.
