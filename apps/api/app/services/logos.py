"""A church's logo, uploaded as a picture.

The file sits in the same private bucket as recordings, but a logo is public: it shows on the
church's page and in its emails. So the API hands it out itself, under a random name that
changes with every upload, which lets browsers keep it for good.
"""

import asyncio
import logging
import re
from typing import Any
from uuid import UUID, uuid4

from botocore.exceptions import ClientError
from supabase import AsyncClient

from app.clients.storage import delete_file
from app.core.config import Settings
from app.core.errors import AppError
from app.schemas.organization import Organization, OrgUpdate
from app.services import organizations

logger = logging.getLogger("emmaus.api")

MAX_BYTES = 1024 * 1024
TYPES = {"png": "image/png", "jpg": "image/jpeg", "webp": "image/webp"}
_NAME = re.compile(r"[0-9a-f]{32}\.(png|jpg|webp)")
NOT_FOUND = "This logo does not exist"


def kind_of(data: bytes) -> str | None:
    """What the picture really is, from its first bytes. What the sender calls it is not
    trusted, and SVG is left out because it can carry scripts."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def _key(org_id: Any, name: str) -> str:
    return f"logos/{org_id}/{name}"


async def _forget(r2: Any, settings: Settings, org: dict[str, Any]) -> None:
    """Deletes the uploaded file a church no longer uses. A logo linked from elsewhere has
    none. The church's new logo is already saved, so a failure here is only logged."""
    url = org.get("logo_url") or ""
    name = url.rsplit("/", 1)[-1]
    if r2 is None or f"/public/logos/{org['id']}/" not in url or not _NAME.fullmatch(name):
        return
    try:
        await delete_file(r2, settings.r2_bucket, _key(org["id"], name))
    except Exception:
        logger.exception("Could not delete an old church logo")


async def _save(
    db: AsyncClient, org: dict[str, Any], actor_id: UUID, url: str | None
) -> Organization:
    change = OrgUpdate.model_construct(_fields_set={"logo_url"}, logo_url=url)
    return await organizations.update(db, org, actor_id, change)


async def upload(
    db: AsyncClient,
    r2: Any,
    settings: Settings,
    org: dict[str, Any],
    actor_id: UUID,
    data: bytes,
    public_base: str,
) -> Organization:
    if r2 is None:
        raise AppError(503, "Picture storage is not set up yet")
    if len(data) > MAX_BYTES:
        raise AppError(413, "This picture is too large. Choose one under 1 MB.")
    kind = kind_of(data)
    if kind is None:
        raise AppError(415, "Choose a PNG, JPEG or WebP picture")
    name = f"{uuid4().hex}.{kind}"
    await asyncio.to_thread(
        r2.put_object,
        Bucket=settings.r2_bucket,
        Key=_key(org["id"], name),
        Body=data,
        ContentType=TYPES[kind],
    )
    saved = await _save(db, org, actor_id, f"{public_base}/public/logos/{org['id']}/{name}")
    await _forget(r2, settings, org)
    return saved


async def remove(
    db: AsyncClient, r2: Any, settings: Settings, org: dict[str, Any], actor_id: UUID
) -> Organization:
    saved = await _save(db, org, actor_id, None)
    await _forget(r2, settings, org)
    return saved


async def read(r2: Any, settings: Settings, org_id: UUID, name: str) -> tuple[bytes, str]:
    """The picture and its type. Only names this service makes can be asked for, so nothing
    else in the bucket can be reached from here."""
    match = _NAME.fullmatch(name)
    if r2 is None or match is None:
        raise AppError(404, NOT_FOUND)

    def fetch() -> bytes:
        found = r2.get_object(Bucket=settings.r2_bucket, Key=_key(org_id, name))
        return found["Body"].read()

    try:
        return await asyncio.to_thread(fetch), TYPES[match[1]]
    except ClientError as error:
        raise AppError(404, NOT_FOUND) from error
