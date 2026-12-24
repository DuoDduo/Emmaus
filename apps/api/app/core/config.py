"""Application settings, read from environment variables or apps/api/.env.

The server refuses to start if a required setting is missing, and names it.
"""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    web_origin: str = "http://localhost:3000"
    # Path every route sits under. Empty locally; "/api" on Vercel, where the
    # website and the API share one domain (see vercel.json).
    api_prefix: str = ""

    # Supabase (local values are printed by `pnpm db:start`)
    supabase_url: str
    supabase_service_role_key: str

    # LiveKit project (Settings > Keys)
    livekit_url: str
    livekit_api_key: str
    livekit_api_secret: str

    # Cloudflare R2 bucket for recordings. Optional: leave empty to run without
    # recording; everything else still works.
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = "emmaus-recordings"

    # Background jobs. Vercel Cron (and any outside scheduler) must send
    # `Authorization: Bearer <CRON_SECRET>`. Empty: the job endpoints refuse.
    cron_secret: str = ""

    # Email through Brevo's HTTP API. Empty key: emails are logged, not sent.
    brevo_api_key: str = ""
    email_from_address: str = "no-reply@example.com"
    email_from_name: str = "Emmaus"

    # Phone notifications go through Expo. Only needed if the Expo project turns on
    # "enhanced security for push notifications".
    expo_access_token: str = ""

    # Scripture text from API.Bible. Empty key: the Bible panel shows references only.
    api_bible_key: str = ""
    api_bible_url: str = "https://rest.api.bible/v1"
    # Which translation to show. List yours with GET /v1/bibles (see docs/setup.md).
    api_bible_bible_id: str = "de4e12af7f28f599-02"

    # Payments. Each provider is switched on by its secret key.
    paystack_secret_key: str = ""
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    # Stripe price ids per plan, e.g. {"growth": "price_123", "church": "price_456"}.
    stripe_prices: dict[str, str] = {}

    @property
    def email_enabled(self) -> bool:
        return bool(self.brevo_api_key)

    @property
    def bible_enabled(self) -> bool:
        return bool(self.api_bible_key)

    @property
    def recordings_enabled(self) -> bool:
        return bool(self.r2_account_id and self.r2_access_key_id and self.r2_secret_access_key)

    @property
    def r2_endpoint(self) -> str:
        return f"https://{self.r2_account_id}.r2.cloudflarestorage.com"

    @property
    def livekit_http_url(self) -> str:
        """LiveKit's server API uses https:// even though rooms use wss://."""
        return self.livekit_url.replace("wss://", "https://").replace("ws://", "http://")


@lru_cache
def get_settings() -> Settings:
    """One Settings object for the whole process."""
    return Settings()  # type: ignore[call-arg]  # values come from the environment
