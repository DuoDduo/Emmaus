"""Scripture text for the shared Bible panel, with a short-lived cache.

The reference is parsed here (app/core/bible_refs.py), fetched through the
BibleProvider, and kept in bible_passages for BIBLE_CACHE_HOURS. Text is only ever
what the provider returned: nothing is made up when it fails.
"""

from datetime import UTC, datetime, timedelta

from supabase import AsyncClient

from app.clients.bible import BibleError, BibleProvider
from app.core.bible_refs import ReferenceProblem, to_passage_id
from app.core.errors import AppError
from app.schemas.bible import BiblePassage

# Kept short on purpose: confirm API.Bible's caching terms before raising it.
BIBLE_CACHE_HOURS = 24


async def get_passage(db: AsyncClient, provider: BibleProvider, reference: str) -> BiblePassage:
    try:
        passage_id = to_passage_id(reference)
    except ReferenceProblem as exc:
        raise AppError(422, str(exc)) from exc

    fresh_after = datetime.now(UTC) - timedelta(hours=BIBLE_CACHE_HOURS)
    cached = await (
        db.table("bible_passages")
        .select("passage_id, reference, content, copyright, fetched_at")
        .eq("bible_id", provider.bible_id)
        .eq("passage_id", passage_id)
        .gte("fetched_at", fresh_after.isoformat())
        .limit(1)
        .execute()
    )
    if cached.data:
        row = cached.data[0]
        return BiblePassage(
            reference=row["reference"],
            passage_id=row["passage_id"],
            text=row["content"],
            copyright=row["copyright"],
            cached=True,
        )

    try:
        passage = await provider.get_passage(passage_id)
    except BibleError as exc:
        raise AppError(exc.status, exc.message) from exc

    await (
        db.table("bible_passages")
        .upsert(
            {
                "bible_id": provider.bible_id,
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
    )
