from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.api.deps import Bible, Db, OrgMember, get_current_user
from app.schemas.bible import BiblePassage, BibleTranslations, BibleVerseNumbers
from app.schemas.bible_note import BibleNote, BibleNoteCreate, BibleNoteUpdate
from app.services import bible as service
from app.services import bible_notes as notes

router = APIRouter(
    prefix="/orgs/{org_slug}/bible",
    tags=["Bible"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/passage", response_model=BiblePassage)
async def get_passage(
    ctx: OrgMember,
    db: Db,
    provider: Bible,
    ref: Annotated[str, Query(min_length=2, max_length=60)],
    bible: Annotated[str | None, Query(max_length=40, pattern=r"^[A-Za-z0-9-]+$")] = None,
):
    """The text of a passage, e.g. ?ref=Luke 24:13-35, for members of this church.
    `bible` picks a translation from /bible/translations; leave it out for the default."""
    return await service.get_passage(db, provider, ref, bible)


@router.get("/translations", response_model=BibleTranslations)
async def list_translations(ctx: OrgMember, provider: Bible):
    """The translations readers can choose from (those the API.Bible key includes)."""
    return await service.list_translations(provider)


@router.get("/verses", response_model=BibleVerseNumbers)
async def list_verses(
    ctx: OrgMember,
    provider: Bible,
    book: Annotated[str, Query(pattern=r"^[A-Z0-9]{3}$")],
    chapter: Annotated[int, Query(ge=1, le=150)],
    bible: Annotated[str | None, Query(max_length=40, pattern=r"^[A-Za-z0-9-]+$")] = None,
):
    return await service.verse_numbers(provider, book, chapter, bible)


@router.get("/notes", response_model=list[BibleNote])
async def list_notes(
    ctx: OrgMember,
    db: Db,
    ref: Annotated[str | None, Query(min_length=2, max_length=60)] = None,
):
    """Your own notes and bookmarks in this church, newest first (?ref= for one passage)."""
    return await notes.list_notes(db, ctx.org_id, ctx.user.id, ref)


@router.post("/notes", response_model=BibleNote, status_code=201)
async def create_note(body: BibleNoteCreate, ctx: OrgMember, db: Db):
    """A note on a passage; leave out `body` for a bookmark."""
    return await notes.create_note(db, ctx.org_id, ctx.user.id, body)


@router.patch("/notes/{note_id}", response_model=BibleNote)
async def update_note(note_id: UUID, body: BibleNoteUpdate, ctx: OrgMember, db: Db):
    return await notes.update_note(db, ctx.org_id, ctx.user.id, note_id, body)


@router.delete("/notes/{note_id}", status_code=204)
async def delete_note(note_id: UUID, ctx: OrgMember, db: Db) -> None:
    await notes.delete_note(db, ctx.org_id, ctx.user.id, note_id)
