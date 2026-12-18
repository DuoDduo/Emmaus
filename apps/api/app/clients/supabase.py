"""Server-side Supabase client.

It uses the service role key, which bypasses row-level security, so every
service checks permissions itself. Never send this key to the browser.
"""

from supabase import AsyncClient, acreate_client

from app.core.config import Settings


async def create_supabase(settings: Settings) -> AsyncClient:
    return await acreate_client(settings.supabase_url, settings.supabase_service_role_key)
