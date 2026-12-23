"""Tells the church when a session goes live, so people join it (and other leaders
see it is already running instead of trying to start it again).

Sent once per session: only the call that turns a scheduled session live sends it.
Group sessions reach that group's members; church-wide ones reach every active member.
The person who started it is left out.
"""

from typing import Any
from uuid import UUID

from supabase import AsyncClient

from app.clients.push import PushProvider
from app.services import church_messages
from app.services import push as phones
from app.services.notifications import active_members, notify


async def _org(db: AsyncClient, org_id: UUID | str) -> dict[str, Any] | None:
    result = await (
        db.table("organizations").select("id, slug, name").eq("id", str(org_id)).execute()
    )
    return result.data[0] if result.data else None


async def _group_member_ids(db: AsyncClient, group_id: str) -> set[str]:
    result = await (
        db.table("group_members").select("profile_id").eq("group_id", str(group_id)).execute()
    )
    return {str(row["profile_id"]) for row in result.data}


async def notify_live(
    db: AsyncClient,
    session: dict[str, Any],
    starter_id: UUID | str | None,
    web_origin: str,
    push: PushProvider | None = None,
) -> int:
    """Sends the "live now" notice for `session` (a full row). Returns how many."""
    org = await _org(db, session["org_id"])
    if not org:
        return 0
    members = await active_members(db, org["id"])
    if session.get("group_id"):
        allowed = await _group_member_ids(db, session["group_id"])
        members = [m for m in members if str(m["id"]) in allowed]
    members = [m for m in members if str(m["id"]) != str(starter_id)]
    if not members:
        return 0

    org = await church_messages.with_style(db, org)  # read once, not per member
    starter = session.get("started_by_name")
    body = f"{starter} started it. Join now." if starter else "It has started. Join now."
    title = f"{session['title']} is live now"
    link = f"/c/{org['slug']}/sessions/{session['id']}"
    told = []
    for member in members:
        shown = await notify(
            db,
            org=org,
            recipient=member,
            kind="session.live",
            title=title,
            body=body,
            link=link,
            email_choice="email_reminders",
            key=f"session-live:{session['id']}:{member['id']}",
            web_origin=web_origin,
        )
        if shown:
            told.append(member["id"])
    await phones.send(db, push, told, title=title, body=body, link=link)
    return len(members)
