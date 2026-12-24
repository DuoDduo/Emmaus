"""The contact form on the public site. No sign-in needed."""

from fastapi import APIRouter

from app.api.deps import AppSettings, Db
from app.schemas.contact import ContactMessage
from app.services import contact

router = APIRouter(prefix="/public", tags=["Support"])


@router.post("/contact", status_code=202)
async def send_message(body: ContactMessage, db: Db, settings: AppSettings) -> dict[str, bool]:
    """Opens a request in the staff inbox and emails a notice of it."""
    await contact.send(db, settings, body)
    return {"accepted": True}
