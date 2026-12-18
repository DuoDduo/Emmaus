"""LiveKit server clients: recordings (Egress) and webhook checks."""

from livekit import api

from app.core.config import Settings


def create_livekit(settings: Settings) -> api.LiveKitAPI:
    """Must be created inside the running event loop (see app/main.py lifespan)."""
    return api.LiveKitAPI(
        settings.livekit_http_url,
        settings.livekit_api_key,
        settings.livekit_api_secret,
    )


def create_webhook_receiver(settings: Settings) -> api.WebhookReceiver:
    """Checks that webhook calls really come from our LiveKit project."""
    verifier = api.TokenVerifier(settings.livekit_api_key, settings.livekit_api_secret)
    return api.WebhookReceiver(verifier)
