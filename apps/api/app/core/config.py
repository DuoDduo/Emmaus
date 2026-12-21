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
