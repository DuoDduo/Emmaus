"""One router per area. Routes stay thin: read the request, call a service, return."""

from app.api.routes import (
    health,
    profiles,
    quizzes,
    recordings,
    reminders,
    sessions,
    webhooks,
)

ROUTERS = [
    health.router,
    profiles.me_router,
    profiles.members_router,
    sessions.router,
    quizzes.router,
    recordings.router,
    reminders.router,
    webhooks.router,
]
