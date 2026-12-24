"""The public contact form: opens a request in the staff console's inbox and emails a
notice of it to the Emmaus address.

Anyone can use it, so it is limited: a few messages an hour from one address, and a total
for everyone.
"""

import hashlib
from datetime import UTC, datetime, timedelta
from html import escape

from supabase import AsyncClient

from app.core.config import Settings
from app.core.errors import AppError
from app.schemas.contact import ContactMessage
from app.services import email_outbox, support

KIND = "contact.message"
PER_PERSON_AN_HOUR = 3
TOTAL_AN_HOUR = 60
# The topic on the form -> the kind of request in the inbox.
CATEGORIES = {
    "Registering my church": "church",
    "Plans and pricing": "billing",
    "Help with my account": "account",
    "A question": "question",
    "Privacy request": "account",
}


async def _sent_this_hour(db: AsyncClient, reply_to: str | None = None) -> int:
    since = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    query = (
        db.table("email_outbox")
        .select("id", count="exact")
        .eq("kind", KIND)
        .gte("created_at", since)
    )
    if reply_to:
        query = query.eq("reply_to", reply_to)
    return (await query.limit(1).execute()).count or 0


async def send(db: AsyncClient, settings: Settings, data: ContactMessage) -> None:
    if data.website:
        return  # a robot: look accepted, send nothing
    inbox = settings.contact_email
    sender = data.email.lower()
    if await _sent_this_hour(db, sender) >= PER_PERSON_AN_HOUR:
        raise AppError(429, "You have sent a few messages already. Please try again in an hour.")
    if await _sent_this_hour(db) >= TOTAL_AN_HOUR:
        raise AppError(429, f"We are getting a lot of messages. Please email {inbox} instead.")

    # The same message sent twice in a day (a double tap, a retry) makes one request.
    day = datetime.now(UTC).date().isoformat()
    key = hashlib.sha256(f"{day}|{sender}|{data.topic}|{data.message}".encode()).hexdigest()
    church = f"Church: {data.church}\n\n" if data.church else ""
    ticket_id = await support.open_from_website(
        db,
        key=key,
        name=data.name,
        email=sender,
        subject=data.topic,
        category=CATEGORIES[data.topic],
        body=church + data.message,
    )

    details = [("Name", data.name), ("Email", sender), ("Church", data.church or "Not given")]
    details.append(("About", data.topic))
    rows = "".join(f"<p><strong>{label}:</strong> {escape(value)}</p>" for label, value in details)
    body = escape(data.message).replace("\n", "<br>")
    link = f"{settings.web_origin}/platform?view=support&id={ticket_id}"
    await email_outbox.enqueue(
        db,
        to_email=inbox,
        subject=f"Emmaus website: {data.topic} ({data.name})",
        html=(
            f"{rows}<hr><p>{body}</p><hr>"
            f'<p><a href="{escape(link)}">Answer in the staff console</a></p>'
        ),
        text=(
            "\n".join(f"{label}: {value}" for label, value in details)
            + f"\n\n{data.message}\n\nAnswer in the staff console: {link}"
        ),
        kind=KIND,
        idempotency_key=f"contact:{key}",
        reply_to=sender,
    )
