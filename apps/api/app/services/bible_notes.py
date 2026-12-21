"""Personal notes and bookmarks on Bible passages. Private to the person who wrote them."""

from datetime import UTC, datetime
from uuid import UUID

from supabase import AsyncClient

from app.core.bible_refs import ReferenceProblem, to_passage_id
from app.core.errors import AppError, not_found
from app.schemas.bible_note import BibleNote, BibleNoteCreate, BibleNoteUpdate

COLUMNS = "id, reference, passage_id, body, created_at, updated_at"


def _passage_id(reference: str) -> str:
    try:
        return to_passage_id(reference)
    except ReferenceProblem as exc:
        raise AppError(422, str(exc)) from exc


async def list_notes(
    db: AsyncClient, org_id: UUID, profile_id: UUID, reference: str | None = None
) -> list[BibleNote]:
    query = (
        db.table("bible_notes")
        .select(COLUMNS)
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .order("created_at", desc=True)
        .limit(200)
    )
    if reference:
        query = query.eq("passage_id", _passage_id(reference))
    result = await query.execute()
    return [BibleNote.model_validate(row) for row in result.data]


async def create_note(
    db: AsyncClient, org_id: UUID, profile_id: UUID, data: BibleNoteCreate
) -> BibleNote:
    row = {
        "org_id": str(org_id),
        "profile_id": str(profile_id),
        "reference": data.reference,
        "passage_id": _passage_id(data.reference),
        "body": data.body or None,
    }
    result = await db.table("bible_notes").insert(row).execute()
    return BibleNote.model_validate(result.data[0])


async def update_note(
    db: AsyncClient, org_id: UUID, profile_id: UUID, note_id: UUID, data: BibleNoteUpdate
) -> BibleNote:
    update = {"body": data.body or None, "updated_at": datetime.now(UTC).isoformat()}
    result = await (
        db.table("bible_notes")
        .update(update)
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .eq("id", str(note_id))
        .execute()
    )
    if not result.data:
        raise not_found("Note")
    return BibleNote.model_validate(result.data[0])


async def delete_note(db: AsyncClient, org_id: UUID, profile_id: UUID, note_id: UUID) -> None:
    result = await (
        db.table("bible_notes")
        .delete()
        .eq("org_id", str(org_id))
        .eq("profile_id", str(profile_id))
        .eq("id", str(note_id))
        .execute()
    )
    if not result.data:
        raise not_found("Note")
