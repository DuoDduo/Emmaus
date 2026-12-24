"""Notifications to phones, through Expo's push service (exp.host).

Expo passes them on to Google and Apple. It needs no key of ours: the app's own Firebase
and Apple keys are kept in the Expo project. `EXPO_ACCESS_TOKEN` is only needed if the
project turns on Expo's "enhanced security". Tests use tests/fakes.py:FakePush.
"""

from typing import Any, Protocol

import httpx

from app.core.config import Settings

EXPO_URL = "https://exp.host/--/api/v2/push"
MAX_MESSAGES = 100  # Expo's limit for one request
MAX_RECEIPTS = 1000


class PushError(Exception):
    """Expo could not be reached, or refused the whole request."""


class PushProvider(Protocol):
    async def send(self, messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Sends up to MAX_MESSAGES. One ticket per message, in the same order."""
        ...

    async def receipts(self, ticket_ids: list[str]) -> dict[str, dict[str, Any]]:
        """What became of earlier sends, by ticket id. Missing means not known yet."""
        ...


class ExpoPush:
    def __init__(self, settings: Settings) -> None:
        self.headers = {"accept": "application/json"}
        if settings.expo_access_token:
            self.headers["authorization"] = f"Bearer {settings.expo_access_token}"

    async def _post(self, path: str, body: Any) -> Any:
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.post(f"{EXPO_URL}/{path}", json=body, headers=self.headers)
        except httpx.HTTPError as exc:
            raise PushError(f"Could not reach Expo: {type(exc).__name__}") from exc
        if response.status_code != 200:
            raise PushError(f"Expo answered {response.status_code}")
        return response.json().get("data")

    async def send(self, messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
        return await self._post("send", messages) or []

    async def receipts(self, ticket_ids: list[str]) -> dict[str, dict[str, Any]]:
        return await self._post("getReceipts", {"ids": ticket_ids}) or {}


def create_push_provider(settings: Settings) -> PushProvider:
    return ExpoPush(settings)
