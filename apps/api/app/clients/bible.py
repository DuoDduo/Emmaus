"""Scripture text. Services depend on BibleProvider, never on API.Bible directly.

- ApiBible: API.Bible (https://docs.api.bible), `api-key` header,
  GET /bibles (the translations the key can use) and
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


@dataclass(frozen=True)
class Translation:
    id: str
    name: str
    abbreviation: str
    language: str


class BibleError(Exception):
    """The passage could not be fetched. `message` is safe to show to people."""

    def __init__(self, message: str, status: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


class BibleProvider(Protocol):
    name: str
    bible_id: str

    async def get_passage(self, passage_id: str, bible_id: str | None = None) -> Passage: ...

    async def list_translations(self) -> list[Translation]: ...

    async def list_verse_ids(self, bible_id: str, chapter_id: str) -> list[str]: ...


class ApiBible:
    name = "api.bible"

    def __init__(self, settings: Settings) -> None:
        self.key = settings.api_bible_key
        self.base = settings.api_bible_url.rstrip("/")
        self.bible_id = settings.api_bible_bible_id

    async def list_verse_ids(self, bible_id: str, chapter_id: str) -> list[str]:
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(
                    f"{self.base}/bibles/{bible_id}/chapters/{chapter_id}/verses",
                    headers={"api-key": self.key},
                )
        except httpx.HTTPError as exc:
            raise BibleError("The Bible service could not be reached. Try again.") from exc
        if response.status_code in (400, 404):
            raise BibleError("That chapter was not found in this translation", 404)
        if response.status_code != 200:
            raise BibleError("The Bible service is not answering right now. Try again.")
        return [str(item["id"]) for item in response.json().get("data") or [] if item.get("id")]

    async def list_translations(self) -> list[Translation]:
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.get(f"{self.base}/bibles", headers={"api-key": self.key})
        except httpx.HTTPError as exc:
            raise BibleError("The Bible service could not be reached. Try again.") from exc
        if response.status_code in (401, 403):
            raise BibleError("The Bible service refused the API_BIBLE_KEY", 503)
        if response.status_code != 200:
            raise BibleError("The Bible service is not answering right now. Try again.")
        found = []
        for item in response.json().get("data") or []:
            if not item.get("id") or item.get("type") not in (None, "text"):
                continue
            found.append(
                Translation(
                    id=str(item["id"]),
                    name=str(item.get("nameLocal") or item.get("name") or item["id"]),
                    abbreviation=str(
                        item.get("abbreviationLocal") or item.get("abbreviation") or ""
                    ),
                    language=str((item.get("language") or {}).get("name") or ""),
                )
            )
        return found

    async def get_passage(self, passage_id: str, bible_id: str | None = None) -> Passage:
        bible_id = bible_id or self.bible_id
        url = f"{self.base}/bibles/{bible_id}/passages/{passage_id}"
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
            bible_id=bible_id,
        )


class NoBible:
    name = "none"
    bible_id = ""

    async def list_verse_ids(self, bible_id: str, chapter_id: str) -> list[str]:
        raise BibleError("Scripture text is not set up yet (API_BIBLE_KEY is missing)", 503)

    async def get_passage(self, passage_id: str, bible_id: str | None = None) -> Passage:
        raise BibleError("Scripture text is not set up yet (API_BIBLE_KEY is missing)", 503)

    async def list_translations(self) -> list[Translation]:
        raise BibleError("Scripture text is not set up yet (API_BIBLE_KEY is missing)", 503)


def create_bible_provider(settings: Settings) -> BibleProvider:
    return ApiBible(settings) if settings.bible_enabled else NoBible()
