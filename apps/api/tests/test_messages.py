"""A church's own wording for its emails and notices: saved by admins, used in
announcements, reminders and cancellations, with the Emmaus default when empty."""

import asyncio

from app.clients.email import BrevoEmail, EmailMessage
from app.core.config import get_settings
from app.services import church_messages, email_templates, reminders
from tests.test_reminders import URL, make_due, remind
from tests.test_tenancy import ADMIN, MEMBER, OWNER, PASTOR, SESSION_GRACE

SETTINGS = {
    "senderName": "Grace Church",
    "replyTo": "office@grace.example.org",
    "greeting": "Hi {name},",
    "signature": "Pastor Ade and the {church} team",
    "reminder": {"title": "{session} is soon", "body": "See you {when}, {name}!"},
    "cancelled": {"title": "No {session} this week"},
}


def save(as_user, body=SETTINGS):
    response = as_user(ADMIN).put("/orgs/grace/message-settings", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def church_name(db) -> str:
    return next(o for o in db.tables["organizations"] if o["slug"] == "grace")["name"]


def test_pastors_and_admins_save_the_wording_and_members_cannot(as_user, db) -> None:
    assert as_user(ADMIN).get("/orgs/grace/message-settings").json()["greeting"] is None
    saved = save(as_user)
    assert saved["reminder"]["title"] == "{session} is soon"
    stored = as_user(OWNER).get("/orgs/grace/message-settings").json()
    assert stored["senderName"] == "Grace Church"
    assert as_user(MEMBER).get("/orgs/grace/message-settings").status_code == 403
    assert db.tables["audit_logs"][-1]["action"] == "church.messages_updated"
    assert as_user(PASTOR).get("/orgs/grace/message-settings").status_code == 200


def test_a_bad_reply_address_is_refused(as_user) -> None:
    bad = as_user(ADMIN).put("/orgs/grace/message-settings", json={"replyTo": "not-an-email"})
    assert bad.status_code == 422


def test_announcement_emails_carry_the_greeting_signoff_sender_and_reply_to(as_user, db) -> None:
    save(as_user)
    as_user(PASTOR).post(
        "/orgs/grace/announcements", json={"title": "Prayer night", "body": "Friday at 7"}
    )
    email = next(e for e in db.tables["email_outbox"] if e["to_email"] == "cara@example.com")
    assert "Hi Cara," in email["text_body"]
    assert f"Pastor Ade and the {church_name(db)} team" in email["text_body"]
    assert email["from_name"] == "Grace Church"
    assert email["reply_to"] == "office@grace.example.org"
    # The bell shows the announcement as written; greeting and sign-off are email only.
    note = next(n for n in db.tables["notifications"] if n["profile_id"] == str(MEMBER.id))
    assert note["title"] == "Prayer night" and note["body"] == "Friday at 7"


def test_reminders_and_cancellations_use_the_churchs_wording(as_user, db) -> None:
    save(as_user)
    remind(as_user)
    make_due(db)
    asyncio.run(reminders.deliver_due(db, URL))
    note = db.tables["notifications"][-1]
    assert note["title"] == "Grace study is soon"
    assert note["body"].startswith("See you ") and note["body"].endswith(", Cara!")
    assert "See you" in db.tables["email_outbox"][-1]["text_body"]

    remind(as_user)
    as_user(PASTOR).post(f"/orgs/grace/sessions/{SESSION_GRACE}/cancel")
    assert db.tables["notifications"][-1]["title"] == "No Grace study this week"
    # The body was left empty, so the Emmaus default is used.
    assert db.tables["notifications"][-1]["body"].endswith("is cancelled.")


def test_without_settings_messages_stay_as_before(as_user, db) -> None:
    remind(as_user)
    make_due(db)
    asyncio.run(reminders.deliver_due(db, URL))
    assert db.tables["notifications"][-1]["title"] == "Reminder: Grace study"
    email = db.tables["email_outbox"][-1]
    assert email["from_name"] is None and email["reply_to"] is None


def test_placeholders_fill_only_known_names() -> None:
    values = {"name": "Ade", "church": "Grace"}
    filled = church_messages.fill("Hi {name} from {church} {other}", values)
    assert filled == "Hi Ade from Grace {other}"
    assert church_messages.first_name("  Ade Bello ") == "Ade"
    assert church_messages.first_name(None) == "friend"


def test_emails_use_the_brand_colour_logo_and_escape_everything() -> None:
    html, text = email_templates.render(
        church="Grace <Church>",
        heading="Hello",
        lines=["Line"],
        button="Open",
        url="https://example.org",
        brand_color="#f5d90a",
        logo_url="https://cdn.example.org/logo.png",
        signature="Pastor <b>Ade</b>\nGrace team",
    )
    assert "background:#f5d90a;color:#1b1f1c" in html  # dark text on a light colour
    assert 'src="https://cdn.example.org/logo.png"' in html
    assert "&lt;b&gt;Ade&lt;/b&gt;<br>Grace team" in html and "<b>Ade" not in html
    assert "Grace &lt;Church&gt;" in html
    assert "Pastor <b>Ade</b>\nGrace team" in text
    dark, _ = email_templates.render(
        church="G",
        heading="H",
        lines=[],
        button="Open",
        url="https://x.org",
        brand_color="#102030",
    )
    assert "background:#102030;color:#ffffff" in dark
    unsafe, _ = email_templates.render(
        church="G", heading="H", lines=[], button="Open", url="https://x.org", brand_color="red"
    )
    assert "background:#1f5c3a" in unsafe  # not a hex colour: the Emmaus green


def test_brevo_gets_the_church_sender_name_and_reply_to() -> None:
    body = BrevoEmail(get_settings()).body(
        EmailMessage(
            to_email="a@example.com",
            subject="S",
            html="<p>x</p>",
            text="x",
            from_name="Grace Church",
            reply_to="office@grace.example.org",
        )
    )
    assert body["sender"]["name"] == "Grace Church"
    assert body["replyTo"] == {"email": "office@grace.example.org"}
    default = BrevoEmail(get_settings()).body(
        EmailMessage(to_email="a@example.com", subject="S", html="x", text="x")
    )
    assert "replyTo" not in default
