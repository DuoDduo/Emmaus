"""Cloudflare R2, where recordings and uploads are stored. R2 speaks the S3 API."""

import asyncio
from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from livekit import api

from app.core.config import Settings
from app.core.constants import PLAYBACK_URL_TTL_SECONDS, UPLOAD_URL_TTL_SECONDS


def create_r2(settings: Settings) -> Any:
    return boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def signed_playback_url(
    r2: Any,
    bucket: str,
    storage_key: str,
    download_name: str | None = None,
    content_type: str | None = None,
) -> str:
    """A private, short-lived link to a recording file. Signing happens locally. With
    `download_name`, the browser saves the file under that name instead of playing it. With
    `content_type`, storage says the file is that, whatever it was saved as."""
    params: dict[str, Any] = {"Bucket": bucket, "Key": storage_key}
    if download_name:
        params["ResponseContentDisposition"] = f'attachment; filename="{download_name}"'
    if content_type:
        params["ResponseContentType"] = content_type
    return r2.generate_presigned_url(
        "get_object", Params=params, ExpiresIn=PLAYBACK_URL_TTL_SECONDS
    )


def recording_upload_target(settings: Settings) -> api.S3Upload:
    """Where LiveKit Egress uploads a finished recording."""
    return api.S3Upload(
        access_key=settings.r2_access_key_id,
        secret=settings.r2_secret_access_key,
        bucket=settings.r2_bucket,
        endpoint=settings.r2_endpoint,
        region="auto",
        force_path_style=True,
    )


def signed_upload_url(r2: Any, bucket: str, storage_key: str, content_type: str) -> str:
    """A private, short-lived link the browser PUTs one file to (same Content-Type)."""
    return r2.generate_presigned_url(
        "put_object",
        Params={"Bucket": bucket, "Key": storage_key, "ContentType": content_type},
        ExpiresIn=UPLOAD_URL_TTL_SECONDS,
    )


async def stored_size(r2: Any, bucket: str, storage_key: str) -> int | None:
    """The file's size in bytes, or None when nothing has been uploaded there."""
    try:
        head = await asyncio.to_thread(r2.head_object, Bucket=bucket, Key=storage_key)
    except ClientError:
        return None
    return int(head["ContentLength"])


async def delete_file(r2: Any, bucket: str, storage_key: str) -> None:
    await asyncio.to_thread(r2.delete_object, Bucket=bucket, Key=storage_key)
