from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.common import ApiModel


class DeviceCreate(ApiModel):
    """A phone that agreed to notifications. `token` is Expo's address for it."""

    token: str = Field(max_length=200, pattern=r"^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$")
    platform: Literal["android", "ios"]


class Device(ApiModel):
    """The token is never sent back: the id is enough to remove the phone."""

    id: UUID
    platform: str
