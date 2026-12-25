"""Scripture text for the shared Bible panel, with a short-lived cache.

The reference is parsed here (app/core/bible_refs.py), fetched through the
BibleProvider, and kept in bible_passages for BIBLE_CACHE_HOURS. Text is only ever
what the provider returned: nothing is made up when it fails.
"""

import time
from datetime import UTC, datetime, timedelta

from supabase import AsyncClient

from app.clients.bible import BibleError, BibleProvider, Translation
from app.core.bible_refs import BOOKS, ReferenceProblem, to_passage_id
from app.core.errors import AppError
from app.schemas.bible import BiblePassage, BibleTranslation, BibleTranslations, BibleVerseNumbers

# Kept short on purpose: confirm API.Bible's caching terms before raising it.
BIBLE_CACHE_HOURS = 24
# The list of translations changes rarely; it is kept in memory for an hour per instance.
TRANSLATIONS_CACHE_SECONDS = 3600
_translations: dict[str, tuple[float, list[Translation]]] = {}


async def _available(provider: BibleProvider) -> list[Translation]:
    key = f"{provider.name}:{provider.bible_id}"
    hit = _translations.get(key)
    if hit and time.monotonic() - hit[0] < TRANSLATIONS_CACHE_SECONDS:
        return hit[1]
    try:
        found = await provider.list_translations()
    except BibleError as exc:
        raise AppError(exc.status, exc.message) from exc
    _translations[key] = (time.monotonic(), found)
    return found


def forget_translations() -> None:
    """Empties the in-memory list (tests, or after changing the key)."""
    _translations.clear()


async def list_translations(provider: BibleProvider) -> BibleTranslations:
    """Every text translation the key can use, by language then name; the default first."""
    found = await _available(provider)
    ordered = sorted(
        found,
        key=lambda t: (t.id != provider.bible_id, t.language.lower(), t.name.lower()),
    )
    return BibleTranslations(
        default_id=provider.bible_id,
        translations=[BibleTranslation(**t.__dict__) for t in ordered],
    )


async def _bible_id(provider: BibleProvider, requested: str | None) -> str:
    """The translation to read: the default, or one the key can use."""
    if not requested or requested == provider.bible_id:
        return provider.bible_id
    if requested not in {t.id for t in await _available(provider)}:
        raise AppError(422, "That translation is not available")
    return requested


async def verse_numbers(
    provider: BibleProvider, book: str, chapter: int, bible: str | None
) -> BibleVerseNumbers:
    if book not in {item[0] for item in BOOKS} or not 1 <= chapter <= 150:
        raise AppError(422, "Choose a valid Bible book and chapter")
    bible_id = await _bible_id(provider, bible)
    prefix = f"{book}.{chapter}."
    try:
        ids = await provider.list_verse_ids(bible_id, f"{book}.{chapter}")
    except BibleError as exc:
        raise AppError(exc.status, exc.message) from exc
    # Some editions use bridged or segmented verses. Do not invent numeric boundaries.
    if not ids or any(
        not value.startswith(prefix) or not value[len(prefix) :].isdigit() for value in ids
    ):
        raise AppError(422, "Numbered verse navigation is unavailable for this chapter")
    return BibleVerseNumbers(verses=sorted({int(value[len(prefix) :]) for value in ids}))


async def validate_presentation(
    provider: BibleProvider, reference: str | None, bible: str | None
) -> None:
    if reference is None:
        return
    try:
        to_passage_id(reference)
    except ReferenceProblem as exc:
        raise AppError(422, str(exc)) from exc
    await _bible_id(provider, bible)


async def get_passage(
    db: AsyncClient, provider: BibleProvider, reference: str, bible: str | None = None
) -> BiblePassage:
    try:
        passage_id = to_passage_id(reference)
    except ReferenceProblem as exc:
        raise AppError(422, str(exc)) from exc
    bible_id = await _bible_id(provider, bible)

    fresh_after = datetime.now(UTC) - timedelta(hours=BIBLE_CACHE_HOURS)
    cached = await (
        db.table("bible_passages")
        .select("passage_id, reference, content, copyright, fetched_at")
        .eq("bible_id", bible_id)
        .eq("passage_id", passage_id)
        .gte("fetched_at", fresh_after.isoformat())
        .limit(1)
        .execute()
    )
    if cached.data and cached.data[0].get("content", "").strip():
        row = cached.data[0]
        return BiblePassage(
            reference=row["reference"],
            passage_id=row["passage_id"],
            text=row["content"],
            copyright=row["copyright"],
            cached=True,
            bible_id=bible_id,
        )

    try:
        passage = await provider.get_passage(passage_id, bible_id)
    except BibleError as exc:
        raise AppError(exc.status, exc.message) from exc

    if not passage.text.strip():
        raise AppError(404, "That passage has no text in this translation")

    await (
        db.table("bible_passages")
        .upsert(
            {
                "bible_id": bible_id,
                "passage_id": passage_id,
                "reference": passage.reference or reference,
                "content": passage.text,
                "copyright": passage.copyright,
                "fetched_at": datetime.now(UTC).isoformat(),
            },
            on_conflict="bible_id,passage_id",
        )
        .execute()
    )
    return BiblePassage(
        reference=passage.reference or reference,
        passage_id=passage_id,
        text=passage.text,
        copyright=passage.copyright,
        cached=False,
        bible_id=bible_id,
    )
