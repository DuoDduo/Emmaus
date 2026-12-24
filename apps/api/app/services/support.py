"""Support requests: members, leaders and applicants ask from the app, staff answer from
the console's inbox. The website's contact form lands there too.

Requesters see their own requests and the public replies. Staff also see internal notes,
who it is assigned to and which team holds it. A staff reply emails the requester; a
requester's reply emails the assignee, if there is one.
"""

from datetime import UTC, datetime, timedelta
from html import escape
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

from supabase import AsyncClient

from app.core.config import Settings
from app.core.errors import AppError, not_found
from app.schemas.common import AuthUser
from app.schemas.console import (
    StaffReply,
    StaffTicket,
    SupportMessage,
    SupportTicket,
    SupportTicketCreate,
    TicketUpdate,
)
from app.services import audit, email_outbox
from app.services.staff import profiles_by_id, team_ids_of, teams_by_id

TICKETS_PER_HOUR = 5
OPEN = ("open", "pending")


def _now() -> str:
    return datetime.now(UTC).isoformat()


def _parse(value: str | datetime | None) -> datetime | None:
    if value is None or isinstance(value, datetime):
        return value
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


async def _church_names(db: AsyncClient, ids: list[Any]) -> dict[str, str]:
    wanted = sorted({str(i) for i in ids if i})
    if not wanted:
        return {}
    result = await db.table("organizations").select("id, name").in_("id", wanted).execute()
    return {str(row["id"]): row["name"] for row in result.data}


async def _messages(db: AsyncClient, ticket_id: str, *, internal: bool) -> list[SupportMessage]:
    result = await (
        db.table("support_messages")
        .select("*")
        .eq("ticket_id", ticket_id)
        .order("created_at")
        .execute()
    )
    rows = sorted(result.data, key=lambda r: str(r["created_at"]))
    return [SupportMessage.model_validate(r) for r in rows if internal or not r.get("internal")]


def _unread(row: dict[str, Any]) -> bool:
    staff_reply = _parse(row.get("last_staff_reply_at"))
    seen = _parse(row.get("requester_seen_at"))
    return bool(staff_reply and (seen is None or staff_reply > seen))


def _as_requester_view(
    row: dict[str, Any], churches: dict[str, str], messages: list[SupportMessage] | None = None
) -> SupportTicket:
    return SupportTicket(
        id=row["id"],
        number=row["number"],
        subject=row["subject"],
        category=row["category"],
        status=row["status"],
        created_at=row["created_at"],
        updated_at=row.get("updated_at") or row["created_at"],
        church_name=churches.get(str(row.get("org_id"))) if row.get("org_id") else None,
        unread=_unread(row),
        messages=messages or [],
    )


# --- The requester's side ------------------------------------------------------------------


async def my_tickets(db: AsyncClient, user: AuthUser) -> list[SupportTicket]:
    result = await (
        db.table("support_tickets")
        .select("*")
        .eq("requester_id", str(user.id))
        .order("created_at", desc=True)
        .limit(100)
        .execute()
    )
    churches = await _church_names(db, [r.get("org_id") for r in result.data])
    rows = sorted(result.data, key=lambda r: str(r.get("updated_at") or r["created_at"]))
    return [_as_requester_view(r, churches) for r in reversed(rows)]


async def _own_ticket(db: AsyncClient, user: AuthUser, ticket_id: UUID) -> dict[str, Any]:
    result = await db.table("support_tickets").select("*").eq("id", str(ticket_id)).execute()
    if not result.data or str(result.data[0].get("requester_id")) != str(user.id):
        raise not_found("Support request")
    return result.data[0]


async def my_ticket(db: AsyncClient, user: AuthUser, ticket_id: UUID) -> SupportTicket:
    row = await _own_ticket(db, user, ticket_id)
    await (
        db.table("support_tickets")
        .update({"requester_seen_at": _now()})
        .eq("id", str(ticket_id))
        .execute()
    )
    row["requester_seen_at"] = _now()
    churches = await _church_names(db, [row.get("org_id")])
    messages = await _messages(db, str(ticket_id), internal=False)
    return _as_requester_view(row, churches, messages)


async def open_ticket(db: AsyncClient, user: AuthUser, data: SupportTicketCreate) -> SupportTicket:
    since = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    recent = await (
        db.table("support_tickets")
        .select("id", count="exact")
        .eq("requester_id", str(user.id))
        .gte("created_at", since)
        .execute()
    )
    if (recent.count or 0) >= TICKETS_PER_HOUR:
        raise AppError(429, "You have sent a few requests just now. Reply on one of them instead.")
    org_id = None
    if data.org_slug:
        org = await db.table("organizations").select("id").eq("slug", data.org_slug).execute()
        if org.data:
            member = await (
                db.table("organization_members")
                .select("org_id")
                .eq("org_id", str(org.data[0]["id"]))
                .eq("profile_id", str(user.id))
                .execute()
            )
            # Only link a church they belong to, so nobody can file in another's name.
            if member.data:
                org_id = str(org.data[0]["id"])
    now = _now()
    row = (
        await db.table("support_tickets")
        .insert(
            {
                "requester_id": str(user.id),
                "requester_name": user.display_name[:120] or "Member",
                "requester_email": user.email,
                "org_id": org_id,
                "subject": data.subject,
                "category": data.category,
                "page": data.page,
                "updated_at": now,
                "last_requester_reply_at": now,
                "requester_seen_at": now,
            }
        )
        .execute()
    ).data[0]
    await (
        db.table("support_messages")
        .insert(
            {
                "ticket_id": str(row["id"]),
                "author_id": str(user.id),
                "author_name": user.display_name[:120] or "Member",
                "from_staff": False,
                "body": data.body,
            }
        )
        .execute()
    )
    return await my_ticket(db, user, row["id"])


async def open_from_website(
    db: AsyncClient, *, key: str, name: str, email: str, subject: str, category: str, body: str
) -> UUID:
    """A request from someone who is not signed in. The email is only what they typed, so it
    is never linked to an account. The same `key` twice makes one request."""
    now = _now()
    ticket_id = uuid5(NAMESPACE_URL, f"emmaus-contact:{key}")
    await (
        db.table("support_tickets")
        .upsert(
            {
                "id": str(ticket_id),
                "requester_id": None,
                "requester_name": name,
                "requester_email": email,
                "subject": subject,
                "category": category,
                "page": "the website's contact form",
                "updated_at": now,
                "last_requester_reply_at": now,
            },
            on_conflict="id",
            ignore_duplicates=True,
        )
        .execute()
    )
    await (
        db.table("support_messages")
        .upsert(
            {
                "id": str(uuid5(ticket_id, "first")),
                "ticket_id": str(ticket_id),
                "author_id": None,
                "author_name": name,
                "from_staff": False,
                "body": body,
            },
            on_conflict="id",
            ignore_duplicates=True,
        )
        .execute()
    )
    return ticket_id


async def requester_reply(
    db: AsyncClient, settings: Settings, user: AuthUser, ticket_id: UUID, body: str
) -> SupportTicket:
    row = await _own_ticket(db, user, ticket_id)
    if row["status"] == "closed":
        raise AppError(409, "This request is closed. Send a new one and we will pick it up.")
    now = _now()
    await (
        db.table("support_messages")
        .insert(
            {
                "ticket_id": str(ticket_id),
                "author_id": str(user.id),
                "author_name": user.display_name[:120] or "Member",
                "from_staff": False,
                "body": body,
            }
        )
        .execute()
    )
    # A reply after "resolved" opens it again: the answer did not settle it.
    await (
        db.table("support_tickets")
        .update(
            {
                "status": "open",
                "updated_at": now,
                "last_requester_reply_at": now,
                "requester_seen_at": now,
                "resolved_at": None,
            }
        )
        .eq("id", str(ticket_id))
        .execute()
    )
    if row.get("assignee_id"):
        people = await profiles_by_id(db, [row["assignee_id"]])
        assignee = people.get(str(row["assignee_id"]))
        if assignee and assignee.get("email"):
            link = f"{settings.web_origin}/platform?view=support&id={ticket_id}"
            await email_outbox.enqueue(
                db,
                to_email=assignee["email"],
                to_name=assignee.get("display_name"),
                subject=f"New reply on request #{row['number']}: {row['subject']}"[:200],
                html=(
                    f"<p>{escape(user.display_name)} replied on request #{row['number']}.</p>"
                    f'<p><a href="{escape(link)}">Open it in the staff console</a></p>'
                ),
                text=f"{user.display_name} replied on request #{row['number']}.\n{link}",
                kind="support.reply",
                idempotency_key=f"support-reply:{ticket_id}:{now}",
                profile_id=assignee["id"],
            )
    return await my_ticket(db, user, ticket_id)


async def close_mine(db: AsyncClient, user: AuthUser, ticket_id: UUID) -> SupportTicket:
    await _own_ticket(db, user, ticket_id)
    now = _now()
    await (
        db.table("support_tickets")
        .update({"status": "resolved", "resolved_at": now, "updated_at": now})
        .eq("id", str(ticket_id))
        .execute()
    )
    return await my_ticket(db, user, ticket_id)


# --- The staff side ------------------------------------------------------------------------


async def _staff_views(
    db: AsyncClient, rows: list[dict[str, Any]], with_messages: bool = False
) -> list[StaffTicket]:
    people = await profiles_by_id(db, [r.get("assignee_id") for r in rows])
    teams = await teams_by_id(db)
    churches = await _church_names(db, [r.get("org_id") for r in rows])
    views = []
    for row in rows:
        last_in = _parse(row.get("last_requester_reply_at"))
        last_out = _parse(row.get("last_staff_reply_at"))
        waiting = row["status"] in OPEN and bool(
            last_in and (last_out is None or last_in > last_out)
        )
        messages = await _messages(db, str(row["id"]), internal=True) if with_messages else []
        views.append(
            StaffTicket(
                **{
                    k: row.get(k)
                    for k in (
                        "id",
                        "number",
                        "subject",
                        "category",
                        "status",
                        "priority",
                        "requester_id",
                        "requester_name",
                        "requester_email",
                        "org_id",
                        "assignee_id",
                        "team_id",
                        "page",
                        "created_at",
                        "last_requester_reply_at",
                        "last_staff_reply_at",
                    )
                },  # fmt: skip
                updated_at=row.get("updated_at") or row["created_at"],
                church_name=churches.get(str(row.get("org_id"))),
                assignee_name=people.get(str(row.get("assignee_id")), {}).get("display_name"),
                team_name=teams.get(str(row.get("team_id")), {}).get("name"),
                waiting_on_staff=waiting,
                messages=messages,
            )
        )
    return views


PRIORITY_ORDER = {"urgent": 0, "high": 1, "normal": 2, "low": 3}


async def inbox(
    db: AsyncClient,
    staff_id: UUID,
    *,
    view: str = "all",
    status: str = "active",
    priority: str | None = None,
    search: str = "",
) -> list[StaffTicket]:
    """`view`: mine, unassigned, teams (my teams) or all. `status`: active (open and
    pending), one status, or everything. Urgent first, then the longest waiting."""
    query = db.table("support_tickets").select("*")
    if status == "active":
        query = query.in_("status", OPEN)
    elif status in ("open", "pending", "resolved", "closed"):
        query = query.eq("status", status)
    if priority:
        query = query.eq("priority", priority)
    if view == "mine":
        query = query.eq("assignee_id", str(staff_id))
    elif view == "unassigned":
        query = query.is_("assignee_id", "null")
    rows = (await query.order("updated_at", desc=True).limit(500).execute()).data
    if view == "teams":
        mine = set(await team_ids_of(db, staff_id))
        rows = [r for r in rows if str(r.get("team_id")) in mine]
    needle = search.strip().lower()
    if needle:
        rows = [
            r
            for r in rows
            if needle in r["subject"].lower()
            or needle in (r.get("requester_name") or "").lower()
            or needle in (r.get("requester_email") or "").lower()
            or needle == str(r["number"])
            or needle == f"#{r['number']}"
        ]
    rows.sort(key=lambda r: str(r.get("updated_at") or r["created_at"]))
    rows.sort(key=lambda r: PRIORITY_ORDER.get(r.get("priority", "normal"), 2))
    return await _staff_views(db, rows)


async def staff_ticket(db: AsyncClient, ticket_id: UUID) -> StaffTicket:
    result = await db.table("support_tickets").select("*").eq("id", str(ticket_id)).execute()
    if not result.data:
        raise not_found("Support request")
    return (await _staff_views(db, result.data, with_messages=True))[0]


async def tickets_for(
    db: AsyncClient, *, org_id: UUID | None = None, requester_id: UUID | None = None
) -> list[StaffTicket]:
    query = db.table("support_tickets").select("*")
    if org_id:
        query = query.eq("org_id", str(org_id))
    if requester_id:
        query = query.eq("requester_id", str(requester_id))
    rows = (await query.order("created_at", desc=True).limit(50).execute()).data
    rows.sort(key=lambda r: str(r["created_at"]), reverse=True)
    return await _staff_views(db, rows)


async def staff_reply(
    db: AsyncClient, settings: Settings, staff: AuthUser, ticket_id: UUID, data: StaffReply
) -> StaffTicket:
    current = await staff_ticket(db, ticket_id)
    now = _now()
    await (
        db.table("support_messages")
        .insert(
            {
                "ticket_id": str(ticket_id),
                "author_id": str(staff.id),
                "author_name": staff.display_name[:120] or "Emmaus support",
                "from_staff": True,
                "internal": data.internal,
                "body": data.body,
            }
        )
        .execute()
    )
    values: dict[str, Any] = {"updated_at": now}
    if not data.internal:
        values["last_staff_reply_at"] = now
        # Answered: it now waits on the requester, unless staff already settled it.
        if current.status == "open":
            values["status"] = "pending"
        # Whoever answers an unassigned request takes it.
        if current.assignee_id is None:
            values["assignee_id"] = str(staff.id)
    await db.table("support_tickets").update(values).eq("id", str(ticket_id)).execute()
    if not data.internal and current.requester_email:
        # Someone who wrote from the website has no account to open the conversation with, so
        # they answer the email itself, which reaches the Emmaus address.
        has_account = current.requester_id is not None
        link = f"{settings.web_origin}/support?id={ticket_id}"
        more_html = (
            f'<a href="{escape(link)}">See the whole conversation or reply</a>'
            if has_account
            else "Reply to this email to write back."
        )
        more_text = f"Reply here: {link}" if has_account else "Reply to this email to write back."
        await email_outbox.enqueue(
            db,
            to_email=current.requester_email,
            to_name=current.requester_name,
            subject=f"Re: {current.subject} (request #{current.number})"[:200],
            html=(
                f"<p>Hi {escape(current.requester_name)},</p>"
                f"<p>{escape(data.body).replace(chr(10), '<br>')}</p>"
                f"<p>{escape(staff.display_name)}, Emmaus support</p>"
                f"<p>{more_html}</p>"
            ),
            text=(
                f"Hi {current.requester_name},\n\n{data.body}\n\n"
                f"{staff.display_name}, Emmaus support\n\n{more_text}"
            ),
            kind="support.answer",
            idempotency_key=f"support-answer:{ticket_id}:{now}",
            profile_id=current.requester_id,
            from_name="Emmaus support",
            reply_to=None if has_account else settings.contact_email,
        )
    return await staff_ticket(db, ticket_id)


async def update_ticket(
    db: AsyncClient,
    staff: AuthUser,
    ticket_id: UUID,
    data: TicketUpdate,
    *,
    can_assign_others: bool,
) -> StaffTicket:
    current = await staff_ticket(db, ticket_id)
    values: dict[str, Any] = {}
    for field in ("status", "priority", "category"):
        value = getattr(data, field)
        if value is not None and value != getattr(current, field):
            values[field] = value
    if data.unassign:
        values["assignee_id"] = None
    elif data.assignee_id is not None and data.assignee_id != current.assignee_id:
        if data.assignee_id != staff.id and not can_assign_others:
            raise AppError(403, "Only an admin can give a request to someone else")
        found = await (
            db.table("platform_admins")
            .select("profile_id")
            .eq("profile_id", str(data.assignee_id))
            .execute()
        )
        if not found.data:
            raise AppError(422, "Requests can only go to Emmaus staff")
        values["assignee_id"] = str(data.assignee_id)
    if data.clear_team:
        values["team_id"] = None
    elif data.team_id is not None and data.team_id != current.team_id:
        if str(data.team_id) not in await teams_by_id(db):
            raise AppError(422, "That team no longer exists")
        values["team_id"] = str(data.team_id)
    if not values:
        return current
    now = _now()
    values["updated_at"] = now
    if values.get("status") in ("resolved", "closed"):
        values["resolved_at"] = now
    elif values.get("status") in OPEN:
        values["resolved_at"] = None
    await db.table("support_tickets").update(values).eq("id", str(ticket_id)).execute()
    await audit.record(
        db,
        org_id=None,
        actor_id=staff.id,
        action="support.updated",
        target_type="support_ticket",
        target_id=ticket_id,
        metadata={k: v for k, v in values.items() if k != "updated_at" and k != "resolved_at"},
    )
    return await staff_ticket(db, ticket_id)
