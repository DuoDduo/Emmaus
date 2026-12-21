"""Inside a session: waiting room, chat, raised hands and leader controls.

Members must be admitted to chat or raise a hand; every leader action is audited.
"""

from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import Db, LiveKit, OrgLeader, OrgMember, get_current_user
from app.schemas.room import ChatCreate, ChatMessage, HandUpdate, RaisedHand, WaitingPerson
from app.services import audit
from app.services import live_room as service
from app.services.sessions import get_session_row

router = APIRouter(
    prefix="/orgs/{org_slug}/sessions/{session_id}/room",
    tags=["Live room"],
    dependencies=[Depends(get_current_user)],
)


async def _audit(db, ctx, action: str, session_id: UUID, person: UUID | None = None) -> None:
    await audit.record(
        db,
        org_id=ctx.org_id,
        actor_id=ctx.user.id,
        action=action,
        target_type="session",
        target_id=session_id,
        metadata={"profile_id": str(person)} if person else {},
    )


# --- Waiting room -------------------------------------------------------------------


@router.get("/waiting", response_model=list[WaitingPerson])
async def list_waiting(session_id: UUID, ctx: OrgLeader, db: Db):
    await get_session_row(db, ctx.org_id, session_id)
    return await service.list_waiting(db, ctx.org_id, session_id)


@router.post("/waiting/admit-all")
async def admit_all(session_id: UUID, ctx: OrgLeader, db: Db) -> dict[str, int]:
    await get_session_row(db, ctx.org_id, session_id)
    count = await service.decide(db, ctx.org_id, session_id, None, "admitted", ctx.user.id)
    await _audit(db, ctx, "room.admitted_all", session_id)
    return {"admitted": count}


@router.post("/waiting/{profile_id}/admit", status_code=204)
async def admit(session_id: UUID, profile_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await get_session_row(db, ctx.org_id, session_id)
    await service.decide(db, ctx.org_id, session_id, profile_id, "admitted", ctx.user.id)
    await _audit(db, ctx, "room.admitted", session_id, profile_id)


@router.post("/waiting/{profile_id}/deny", status_code=204)
async def deny(session_id: UUID, profile_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await get_session_row(db, ctx.org_id, session_id)
    await service.decide(db, ctx.org_id, session_id, profile_id, "denied", ctx.user.id)
    await _audit(db, ctx, "room.denied", session_id, profile_id)


# --- Chat -------------------------------------------------------------------------------


@router.get("/messages", response_model=list[ChatMessage])
async def list_messages(session_id: UUID, ctx: OrgMember, db: Db):
    session = await get_session_row(db, ctx.org_id, session_id)
    await service.require_admitted(db, session, ctx.user.id, ctx.at_least("leader"))
    return await service.list_messages(db, ctx.org_id, session_id)


@router.post("/messages", response_model=ChatMessage, status_code=201)
async def post_message(session_id: UUID, body: ChatCreate, ctx: OrgMember, db: Db):
    session = await get_session_row(db, ctx.org_id, session_id)
    await service.require_admitted(db, session, ctx.user.id, ctx.at_least("leader"))
    return await service.post_message(
        db, ctx.org_id, session, ctx.user.id, ctx.user.display_name, body.body
    )


@router.delete("/messages/{message_id}", status_code=204)
async def delete_message(session_id: UUID, message_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await service.delete_message(db, ctx.org_id, session_id, message_id, ctx.user.id)
    await _audit(db, ctx, "room.message_deleted", session_id)


# --- Raised hands ---------------------------------------------------------------------


@router.get("/hands", response_model=list[RaisedHand])
async def list_hands(session_id: UUID, ctx: OrgMember, db: Db):
    session = await get_session_row(db, ctx.org_id, session_id)
    await service.require_admitted(db, session, ctx.user.id, ctx.at_least("leader"))
    return await service.list_hands(db, ctx.org_id, session_id)


@router.put("/hand", status_code=204)
async def set_my_hand(session_id: UUID, body: HandUpdate, ctx: OrgMember, db: Db) -> None:
    session = await get_session_row(db, ctx.org_id, session_id)
    await service.require_admitted(db, session, ctx.user.id, ctx.at_least("leader"))
    await service.set_hand(db, ctx.org_id, session_id, ctx.user.id, body.raised)


@router.post("/hands/{profile_id}/lower", status_code=204)
async def lower_hand(session_id: UUID, profile_id: UUID, ctx: OrgLeader, db: Db) -> None:
    await get_session_row(db, ctx.org_id, session_id)
    await service.set_hand(db, ctx.org_id, session_id, profile_id, False)


# --- Leader controls (LiveKit server API) ---------------------------------------------


@router.post("/participants/{profile_id}/mute")
async def mute(
    session_id: UUID, profile_id: UUID, ctx: OrgLeader, db: Db, livekit: LiveKit
) -> dict[str, int]:
    session = await get_session_row(db, ctx.org_id, session_id)
    muted = await service.mute(livekit, session["room_name"], profile_id)
    await _audit(db, ctx, "room.muted", session_id, profile_id)
    return {"muted": muted}


@router.post("/participants/{profile_id}/remove", status_code=204)
async def remove(
    session_id: UUID, profile_id: UUID, ctx: OrgLeader, db: Db, livekit: LiveKit
) -> None:
    session = await get_session_row(db, ctx.org_id, session_id)
    await service.remove(db, livekit, ctx.org_id, session, profile_id)
    await _audit(db, ctx, "room.removed", session_id, profile_id)


@router.post("/end", status_code=204)
async def end(session_id: UUID, ctx: OrgLeader, db: Db, livekit: LiveKit) -> None:
    session = await get_session_row(db, ctx.org_id, session_id)
    await service.end_room(db, livekit, ctx.org_id, session)
    await _audit(db, ctx, "room.ended", session_id)
