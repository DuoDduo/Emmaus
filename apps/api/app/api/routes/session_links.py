"""Session share links: anyone may look at one; signed-in people accept it; when the
session allows it, guests join with a name and email and no account."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Path, Query

from app.api.deps import AppSettings, Bible, CurrentUser, Db, get_current_user
from app.schemas.bible import BiblePassage, BibleTranslations, BibleVerseNumbers
from app.schemas.guest import GuestJoinResult, GuestPass, GuestRequest
from app.schemas.room import ChatCreate, ChatMessage, HandUpdate, RaisedHand, ScriptureState
from app.schemas.session_link import SessionLinkAccepted, SessionLinkPreview
from app.schemas.study_question import StudyQuestion, StudyQuestionCreate, StudyQuestionVote
from app.services import guests, session_links

Token = Annotated[str, Path(min_length=16, max_length=100)]
# The guest's private key, from POST .../guests. Sent as a header, never in the address.
GuestKey = Annotated[str | None, Header(alias="X-Guest-Key", max_length=200)]

public_router = APIRouter(prefix="/public/session-links", tags=["Public"])
router = APIRouter(
    prefix="/session-links", tags=["Sessions"], dependencies=[Depends(get_current_user)]
)


@public_router.get("/{token}", response_model=SessionLinkPreview)
async def preview_link(token: Token, db: Db):
    """The church and the session a share link points to. No sign-in needed."""
    return await session_links.preview(db, token)


@router.post("/{token}/accept", response_model=SessionLinkAccepted)
async def accept_link(token: Token, user: CurrentUser, db: Db):
    """Say you are coming. Someone who is not a member joins the church as a member."""
    return await session_links.accept(db, token, user)


# --- Guests (no account) ------------------------------------------------------------


@public_router.post("/{token}/guests", response_model=GuestPass, status_code=201)
async def ask_to_join_as_guest(token: Token, body: GuestRequest, db: Db, key: GuestKey = None):
    """Join this session as a guest with a name and email. Never makes them a member.
    Someone coming back sends the key they have, so they need not wait again."""
    return await guests.request(db, token, body, key)


@public_router.post("/{token}/guests/{guest_id}/join", response_model=GuestJoinResult)
async def guest_join(
    token: Token, guest_id: UUID, db: Db, settings: AppSettings, key: GuestKey = None
):
    """A LiveKit token once a leader has let the guest in; `waiting` until then."""
    return await guests.join(db, settings, token, guest_id, key)


@public_router.get("/{token}/guests/{guest_id}/messages", response_model=list[ChatMessage])
async def guest_messages(token: Token, guest_id: UUID, db: Db, key: GuestKey = None):
    return await guests.list_messages(db, token, guest_id, key)


@public_router.get("/{token}/guests/{guest_id}/scripture", response_model=ScriptureState)
async def guest_scripture(token: Token, guest_id: UUID, db: Db, key: GuestKey = None):
    return await guests.scripture_state(db, token, guest_id, key)


@public_router.post(
    "/{token}/guests/{guest_id}/messages", response_model=ChatMessage, status_code=201
)
async def guest_send(token: Token, guest_id: UUID, body: ChatCreate, db: Db, key: GuestKey = None):
    return await guests.post_message(db, token, guest_id, key, body.body)


@public_router.get("/{token}/guests/{guest_id}/hands", response_model=list[RaisedHand])
async def guest_hands(token: Token, guest_id: UUID, db: Db, key: GuestKey = None):
    return await guests.list_hands(db, token, guest_id, key)


@public_router.put("/{token}/guests/{guest_id}/hand", status_code=204)
async def guest_hand(
    token: Token, guest_id: UUID, body: HandUpdate, db: Db, key: GuestKey = None
) -> None:
    await guests.set_hand(db, token, guest_id, key, body.raised)


@public_router.get("/{token}/guests/{guest_id}/bible/passage", response_model=BiblePassage)
async def guest_passage(
    token: Token,
    guest_id: UUID,
    db: Db,
    provider: Bible,
    ref: Annotated[str, Query(min_length=2, max_length=60)],
    bible: Annotated[str | None, Query(max_length=40, pattern=r"^[A-Za-z0-9-]+$")] = None,
    key: GuestKey = None,
):
    """The text of a passage, for a guest who has been let in."""
    return await guests.get_passage(db, provider, token, guest_id, key, ref, bible)


@public_router.get(
    "/{token}/guests/{guest_id}/bible/translations", response_model=BibleTranslations
)
async def guest_translations(
    token: Token, guest_id: UUID, db: Db, provider: Bible, key: GuestKey = None
):
    return await guests.list_translations(db, provider, token, guest_id, key)


@public_router.get("/{token}/guests/{guest_id}/bible/verses", response_model=BibleVerseNumbers)
async def guest_verses(
    token: Token,
    guest_id: UUID,
    db: Db,
    provider: Bible,
    book: Annotated[str, Query(pattern=r"^[A-Z0-9]{3}$")],
    chapter: Annotated[int, Query(ge=1, le=150)],
    bible: Annotated[str | None, Query(max_length=40, pattern=r"^[A-Za-z0-9-]+$")] = None,
    key: GuestKey = None,
):
    return await guests.verse_numbers(db, provider, token, guest_id, key, book, chapter, bible)


@public_router.get("/{token}/guests/{guest_id}/questions", response_model=list[StudyQuestion])
async def guest_questions(token: Token, guest_id: UUID, db: Db, key: GuestKey = None):
    """The session's question box, for a guest who has been let in."""
    return await guests.list_questions(db, token, guest_id, key)


@public_router.post(
    "/{token}/guests/{guest_id}/questions", response_model=StudyQuestion, status_code=201
)
async def guest_ask(
    token: Token, guest_id: UUID, body: StudyQuestionCreate, db: Db, key: GuestKey = None
):
    return await guests.ask_question(db, token, guest_id, key, body)


@public_router.put(
    "/{token}/guests/{guest_id}/questions/{question_id}/vote", response_model=StudyQuestion
)
async def guest_vote(
    token: Token,
    guest_id: UUID,
    question_id: UUID,
    body: StudyQuestionVote,
    db: Db,
    key: GuestKey = None,
):
    return await guests.vote_question(db, token, guest_id, key, question_id, body.voted)
