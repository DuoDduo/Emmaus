"""One router per area. Routes stay thin: read the request, call a service, return.

Church routes live under /orgs/{org_slug}/ and check membership through the Org*
dependencies in app/api/deps.py.
"""

from app.api.routes import (
    bible,
    billing,
    health,
    invitations,
    jobs,
    members,
    notifications,
    organizations,
    platform,
    profiles,
    quizzes,
    recordings,
    reminders,
    room,
    session_links,
    sessions,
    structure,
    study_questions,
    webhooks,
)

ROUTERS = [
    health.router,
    organizations.public_router,
    invitations.link_router,
    session_links.public_router,
    session_links.router,
    profiles.router,
    organizations.router,
    platform.router,
    members.router,
    invitations.church_router,
    sessions.router,
    quizzes.router,
    recordings.router,
    recordings.series_router,
    reminders.router,
    notifications.router,
    bible.router,
    billing.router,
    room.router,
    study_questions.router,
    structure.router,
    webhooks.router,
    jobs.router,
]
