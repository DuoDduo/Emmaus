"""In-app support for anyone signed in: ask Emmaus a question, follow the replies.

Also the public door for errors that people's browsers catch, so staff see them in the
console's error log.
"""

from uuid import UUID

from fastapi import APIRouter

from app.api.deps import AppSettings, CurrentUser, Db
from app.schemas.console import ClientError, SupportReply, SupportTicket, SupportTicketCreate
from app.services import app_errors, support

router = APIRouter(prefix="/support", tags=["Support"])
public_router = APIRouter(prefix="/public", tags=["Support"])


@router.get("/tickets", response_model=list[SupportTicket])
async def my_tickets(user: CurrentUser, db: Db):
    """Your requests, newest first. `unread` marks a reply you have not opened."""
    return await support.my_tickets(db, user)


@router.post("/tickets", response_model=SupportTicket, status_code=201)
async def open_ticket(body: SupportTicketCreate, user: CurrentUser, db: Db):
    """Ask Emmaus support something. At most five new requests an hour."""
    return await support.open_ticket(db, user, body)


@router.get("/tickets/{ticket_id}", response_model=SupportTicket)
async def my_ticket(ticket_id: UUID, user: CurrentUser, db: Db):
    return await support.my_ticket(db, user, ticket_id)


@router.post("/tickets/{ticket_id}/messages", response_model=SupportTicket, status_code=201)
async def reply(
    ticket_id: UUID, body: SupportReply, user: CurrentUser, db: Db, settings: AppSettings
):
    return await support.requester_reply(db, settings, user, ticket_id, body.body)


@router.post("/tickets/{ticket_id}/resolve", response_model=SupportTicket)
async def resolve(ticket_id: UUID, user: CurrentUser, db: Db):
    """Mark your own request as sorted. Replying later opens it again."""
    return await support.close_mine(db, user, ticket_id)


@public_router.post("/errors", status_code=202)
async def report_error(body: ClientError, db: Db, settings: AppSettings) -> dict[str, bool]:
    """An error someone's browser caught. Always accepted; floods are dropped quietly."""
    await app_errors.record_client(db, body, None, settings.web_origin)
    return {"accepted": True}
