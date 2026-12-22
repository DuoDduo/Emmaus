"""The question box: questions sent in for whoever leads a study, kept apart from the
chat so none get lost.

Members and guests ask, with their name or without it, and vote for questions they
also want answered. Leaders see the most wanted first, mark them answered or hide
them. A question asked without a name keeps who asked it only so they can see and
remove their own; the API never shows it to anyone else, leaders included.

`asker` is a member's profile id or a guest's "guest_<id>" (see app/core/identity.py).
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from postgrest.exceptions import APIError
from supabase import AsyncClient

from app.core.constants import UNIQUE_VIOLATION
from app.core.errors import AppError, not_found
from app.core.identity import guest_identity
from app.schemas.study_question import (
    QuestionStatus,
    StudyQuestion,
    StudyQuestionCreate,
)

# One person may send a few questions a minute, and a session holds at most this many.
PER_MINUTE = 3
MAX_PER_SESSION = 500


def _when(value: str | datetime) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def _asker(row: dict[str, Any]) -> str | None:
    if row.get("guest_id"):
        return guest_identity(row["guest_id"])
    return row.get("profile_id")


async def _votes_by(db: AsyncClient, question_ids: list[str], voter: str) -> set[str]:
    if not question_ids:
        return set()
    result = await (
        db.table("session_question_votes")
        .select("question_id")
        .eq("voter", voter)
        .in_("question_id", question_ids)
        .execute()
    )
    return {row["question_id"] for row in result.data}


def _view(row: dict[str, Any], viewer: str, voted: set[str]) -> StudyQuestion:
    return StudyQuestion(
        id=row["id"],
        body=row["body"],
        author_name=row.get("author_name"),
        is_guest=bool(row.get("guest_id")),
        is_mine=_asker(row) == viewer,
        status=row["status"],
        votes=row.get("votes") or 0,
        voted=row["id"] in voted,
        created_at=row["created_at"],
        answered_at=row.get("answered_at"),
    )


async def list_questions(
    db: AsyncClient, org_id: UUID, session_id: UUID, viewer: str, is_leader: bool
) -> list[StudyQuestion]:
    """Open questions first, most votes first, then oldest first; answered ones after.
    Hidden questions are shown to leaders only."""
    result = await (
        db.table("session_questions")
        .select("*")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .execute()
    )
    rows = [r for r in result.data if is_leader or r["status"] != "hidden"]
    order = {"open": 0, "answered": 1, "hidden": 2}
    rows.sort(key=lambda r: (order[r["status"]], -(r.get("votes") or 0), r["created_at"]))
    voted = await _votes_by(db, [r["id"] for r in rows], viewer)
    return [_view(row, viewer, voted) for row in rows]


async def ask(
    db: AsyncClient,
    org_id: UUID,
    session: dict[str, Any],
    data: StudyQuestionCreate,
    *,
    profile_id: UUID | None = None,
    guest: dict[str, Any] | None = None,
    name: str | None = None,
) -> StudyQuestion:
    if session["status"] == "cancelled":
        raise AppError(409, "This session was cancelled")
    session_id = str(session["id"])
    existing = await (
        db.table("session_questions").select("*").eq("session_id", session_id).execute()
    )
    if len(existing.data) >= MAX_PER_SESSION:
        raise AppError(409, "This session's question box is full")
    asker = guest_identity(guest["id"]) if guest else str(profile_id)
    since = datetime.now(UTC) - timedelta(minutes=1)
    recent = [r for r in existing.data if _asker(r) == asker and _when(r["created_at"]) >= since]
    if len(recent) >= PER_MINUTE:
        raise AppError(429, "You have sent a few questions just now. Try again in a minute.")
    row = {
        "org_id": str(org_id),
        "session_id": session_id,
        "profile_id": str(profile_id) if profile_id else None,
        "guest_id": str(guest["id"]) if guest else None,
        "author_name": None if data.anonymous else name,
        "body": data.body,
    }
    created = (await db.table("session_questions").insert(row).execute()).data[0]
    return _view(created, asker, set())


async def _question(
    db: AsyncClient, org_id: UUID, session_id: UUID, question_id: UUID
) -> dict[str, Any]:
    result = await (
        db.table("session_questions")
        .select("*")
        .eq("org_id", str(org_id))
        .eq("session_id", str(session_id))
        .eq("id", str(question_id))
        .limit(1)
        .execute()
    )
    if not result.data:
        raise not_found("Question")
    return result.data[0]


async def vote(
    db: AsyncClient,
    org_id: UUID,
    session_id: UUID,
    question_id: UUID,
    voter: str,
    on: bool,
) -> StudyQuestion:
    """Adds or takes back one person's vote, then recounts."""
    row = await _question(db, org_id, session_id, question_id)
    if row["status"] == "hidden":
        raise not_found("Question")
    already = await _votes_by(db, [row["id"]], voter)
    if on and not already:
        try:
            await (
                db.table("session_question_votes")
                .insert({"question_id": str(question_id), "voter": voter})
                .execute()
            )
        except APIError as exc:
            if exc.code != UNIQUE_VIOLATION:
                raise
    elif not on and already:
        await (
            db.table("session_question_votes")
            .delete()
            .eq("question_id", str(question_id))
            .eq("voter", voter)
            .execute()
        )
    counted = await (
        db.table("session_question_votes")
        .select("voter")
        .eq("question_id", str(question_id))
        .execute()
    )
    votes = len(counted.data)
    await db.table("session_questions").update({"votes": votes}).eq("id", row["id"]).execute()
    voted = await _votes_by(db, [row["id"]], voter)
    return _view({**row, "votes": votes}, voter, voted)


async def set_status(
    db: AsyncClient,
    org_id: UUID,
    session_id: UUID,
    question_id: UUID,
    status: QuestionStatus,
    leader_id: UUID,
) -> StudyQuestion:
    row = await _question(db, org_id, session_id, question_id)
    answered = status == "answered"
    values = {
        "status": status,
        "answered_at": datetime.now(UTC).isoformat() if answered else None,
        "answered_by": str(leader_id) if answered else None,
    }
    await db.table("session_questions").update(values).eq("id", row["id"]).execute()
    return _view({**row, **values}, str(leader_id), set())


async def remove_own(
    db: AsyncClient, org_id: UUID, session_id: UUID, question_id: UUID, asker: str
) -> None:
    """The person who asked can take their question back until it is answered."""
    row = await _question(db, org_id, session_id, question_id)
    if _asker(row) != asker:
        raise AppError(403, "You can only remove your own questions")
    if row["status"] == "answered":
        raise AppError(409, "This question has been answered, so it stays")
    await db.table("session_questions").delete().eq("id", row["id"]).execute()
