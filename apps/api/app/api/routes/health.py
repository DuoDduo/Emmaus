from datetime import UTC, datetime

from fastapi import APIRouter

router = APIRouter(tags=["Health"])


@router.get("/health")
async def health() -> dict[str, str]:
    """Used by the host and uptime checks. No sign-in needed."""
    return {"status": "ok", "time": datetime.now(UTC).isoformat()}
