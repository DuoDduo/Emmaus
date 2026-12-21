"""Scripture text. Services depend on BibleProvider, never on API.Bible directly.

- ApiBible: API.Bible (https://docs.api.bible), `api-key` header,
  GET /bibles/{bibleId}/passages/{passageId}?content-type=text
- NoBible: used when API_BIBLE_KEY is empty; says Scripture text is not set up.
  It never invents verses.
Tests use tests/fakes.py:FakeBible. Reference parsing lives in app/core/bible_refs.py.
"""

from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import Settings


@dataclass(frozen=True)
class Passage:
    passage_id: str
    reference: str
    text: str
    copyright: str
    bible_id: str


class BibleError(Exception):
    """The passage could not be fetched. `message` is safe to show to people."""

    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


class BibleProvider(Protocol):
    name: str
    bible_id: str

    async def get_passage(self, passage_id: str) -> Passage: ...


class ApiBible:
    name = "api.bible"

    def __init__(self, settings: Settings) -> None:
        self.key = settings.api_bible_key
        self.base = settings.api_bible_url.rstrip("/")
        self.bible_id = settings.api_bible_bible_id

    async def get_passage(self, passage_id: str) -> Passage:
        url = f"{self.base}/bibles/{self.bible_id}/passages/{passage_id}"
        params = {
            "content-type": "text",
            "include-notes": "false",
            "include-titles": "false",
            "include-chapter-numbers": "false",
            "include-verse-numbers": "true",
        }
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(url, params=params, headers={"api-key": self.key})
        except httpx.HTTPError as exc:
            raise BibleError("The Bible service could not be reached. Try again.") from exc
        if response.status_code in (400, 404):
            raise BibleError("That passage was not found in this translation", 404)
        if response.status_code != 200:
            raise BibleError("The Bible service is not answering right now. Try again.")
        data = response.json().get("data") or {}
        return Passage(
            passage_id=str(data.get("id") or passage_id),
            reference=str(data.get("reference") or ""),
            text=str(data.get("content") or "").strip(),
            copyright=str(data.get("copyright") or "").strip(),
            bible_id=self.bible_id,
        )


class NoBible:
    name = "none"
    bible_id = ""

    async def get_passage(self, passage_id: str) -> Passage:
        raise BibleError("Scripture text is not set up yet (API_BIBLE_KEY is missing)", 503)


def create_bible_provider(settings: Settings) -> BibleProvider:
    return ApiBible(settings) if settings.bible_enabled else NoBible()
