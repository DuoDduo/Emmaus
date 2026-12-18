"""Cloudflare R2, where recordings are stored. R2 speaks the S3 API."""

from typing import Any

import boto3
from botocore.config import Config
from livekit import api

from app.core.config import Settings
from app.core.constants import PLAYBACK_URL_TTL_SECONDS


def create_r2(settings: Settings) -> Any:
    return boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def signed_playback_url(r2: Any, bucket: str, storage_key: str) -> str:
    """A private, short-lived link to a recording file. Signing happens locally."""
    return r2.generate_presigned_url(
        "get_object",
        Params={"Bucket": bucket, "Key": storage_key},
        ExpiresIn=PLAYBACK_URL_TTL_SECONDS,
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
