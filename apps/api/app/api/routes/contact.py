"""The contact form on the public site. No sign-in needed."""

from fastapi import APIRouter

from app.api.deps import AppSettings, Db
from app.schemas.contact import ContactMessage
from app.services import contact

router = APIRouter(prefix="/public", tags=["Support"])


@router.post("/contact", status_code=202)
async def send_message(body: ContactMessage, db: Db, settings: AppSettings) -> dict[str, bool]:
    """Queues the message for the Emmaus inbox; it is sent within a few minutes."""
    await contact.send(db, body, settings.contact_email)
    return {"accepted": True}
