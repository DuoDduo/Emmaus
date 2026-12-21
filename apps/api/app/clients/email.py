"""Sending email. Services depend on the EmailProvider interface, never on Brevo.

- BrevoEmail: Brevo's transactional HTTP API (POST /v3/smtp/email, `api-key` header).
- LogEmail: used when no key is set; writes to the log and pretends it was sent,
  so development works without an account. It never claims a real delivery id.
Tests use tests/fakes.py:FakeEmail.
"""

import logging
from dataclasses import dataclass, field
from typing import Protocol

import httpx

from app.core.config import Settings

logger = logging.getLogger("emmaus.email")

BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email"


@dataclass(frozen=True)
class EmailMessage:
    to_email: str
    subject: str
    html: str
    text: str
    to_name: str | None = None
    tags: list[str] = field(default_factory=list)
    # A church's own sender name ("Grace Church") and where replies should go.
    from_name: str | None = None
    reply_to: str | None = None


class EmailError(Exception):
    """A failed send. `retryable` says whether trying again later may work."""

    def __init__(self, message: str, retryable: bool) -> None:
        super().__init__(message)
        self.retryable = retryable


class EmailProvider(Protocol):
    name: str

    async def send(self, message: EmailMessage) -> str:
        """Sends one email and returns the provider's message id."""
        ...


class BrevoEmail:
    name = "brevo"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def body(self, message: EmailMessage) -> dict:
        recipient = {"email": message.to_email}
        if message.to_name:
            recipient["name"] = message.to_name[:70]
        body = {
            "sender": {
                "email": self.settings.email_from_address,
                "name": (message.from_name or self.settings.email_from_name)[:70],
            },
            "to": [recipient],
            "subject": message.subject,
            "htmlContent": message.html,
            "textContent": message.text,
            "tags": message.tags,
        }
        if message.reply_to:
            body["replyTo"] = {"email": message.reply_to}
        return body

    async def send(self, message: EmailMessage) -> str:
        headers = {"api-key": self.settings.brevo_api_key, "accept": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                response = await client.post(
                    BREVO_SEND_URL, json=self.body(message), headers=headers
                )
        except httpx.HTTPError as exc:
            raise EmailError(f"Could not reach Brevo: {type(exc).__name__}", True) from exc
        return parse_brevo_response(response.status_code, response.text, response)


def parse_brevo_response(status: int, text: str, response: httpx.Response | None = None) -> str:
    """201/202 return the message id. 429 and 5xx are worth retrying; 4xx are not."""
    if status in (200, 201, 202):
        return str((response.json() if response else {}).get("messageId", ""))
    retryable = status == 429 or status >= 500
    raise EmailError(f"Brevo answered {status}: {text[:200]}", retryable)


class LogEmail:
    name = "log"

    async def send(self, message: EmailMessage) -> str:
        logger.info("Email not sent (no BREVO_API_KEY set): %r", message.subject)
        return ""


def create_email_provider(settings: Settings) -> EmailProvider:
    return BrevoEmail(settings) if settings.email_enabled else LogEmail()
