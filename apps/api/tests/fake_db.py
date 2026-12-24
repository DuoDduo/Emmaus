"""A small in-memory stand-in for the Supabase client, for tests only.

It supports the query-builder calls the services use (select, eq, neq, gte, lte,
is_, order, limit, range, insert, update, upsert, delete, execute).

Like Postgres, it fills in column defaults on insert (TABLE_DEFAULTS), and it
resolves simple embeds such as "organizations(name)" through RELATIONS. Other
nested data (e.g. "profiles(...)") is stored on rows by the tests themselves.
Filters on "table.column" read nested dicts.
"""

import itertools
import re
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

# Supabase answers with at most this many rows and does not say it left some out.
MAX_ROWS = 1000

_TICKET_NUMBERS = itertools.count(1)

# Defaults the real schema applies on insert (see supabase/migrations).
TABLE_DEFAULTS: dict[str, dict[str, Any]] = {
    "organizations": {
        "tagline": None,
        "description": None,
        "welcome_message": None,
        "logo_url": None,
        "brand_color": None,
        "timezone": "UTC",
        "country": None,
        "website_url": None,
        "contact_email": None,
        "status": "active",
        "is_public": True,
        "allow_join_requests": True,
        "onboarding": {},
    },
    "organization_members": {"role": "member", "status": "active"},
    "invitations": {"accepted_at": None, "revoked_at": None},
    "sessions": {"status": "scheduled", "description": None, "ends_at": None},
    "quizzes": {"status": "draft"},
    "quiz_questions": {"opened_at": None, "time_limit_seconds": 20},
    "session_questions": {
        "status": "open",
        "votes": 0,
        "answered_at": None,
        "answered_by": None,
        "profile_id": None,
        "guest_id": None,
    },
    "notifications": {"read_at": None, "body": None, "link": None},
    "platform_admins": {"role": "owner", "title": None},
    "support_tickets": {
        "status": "open",
        "priority": "normal",
        "category": "question",
        "assignee_id": None,
        "team_id": None,
        "org_id": None,
        "page": None,
        "last_requester_reply_at": None,
        "last_staff_reply_at": None,
        "requester_seen_at": None,
        "resolved_at": None,
    },
    "support_messages": {"internal": False, "from_staff": False},
    "app_errors": {
        "occurrences": 1,
        "status": "new",
        "assignee_id": None,
        "team_id": None,
        "last_profile_id": None,
        "last_org_id": None,
        "location": None,
        "detail": None,
        "resolved_at": None,
    },
    "email_outbox": {
        "status": "queued",
        "attempts": 0,
        "max_attempts": 5,
        "locked_at": None,
        "last_error": None,
        "sent_at": None,
        "provider_message_id": None,
    },
    "reminders": {"sent_at": None, "cancelled_at": None},
    "room_messages": {"deleted_at": None},
    "hand_raises": {"lowered_at": None},
    "recordings": {
        "status": "recording",
        "title": None,
        "description": None,
        "speaker": None,
        "series_id": None,
        "published": True,
        "source": "live",
        "content_type": None,
        "duration_seconds": None,
        "size_bytes": None,
        "ended_at": None,
        "session_id": None,
        "egress_id": None,
    },
    "media_series": {"description": None},
}

SERIAL_TABLES = {"audit_logs", "job_runs", "billing_events"}
_SERIAL = itertools.count(1)

# Embedded selects the fake can resolve: name -> (table, foreign key column).
RELATIONS: dict[str, tuple[str, str]] = {
    "organizations": ("organizations", "org_id"),
    "sessions": ("sessions", "session_id"),
    "plans": ("plans", "plan_id"),
    "profiles": ("profiles", "profile_id"),
    "media_series": ("media_series", "series_id"),
    "quizzes": ("quizzes", "quiz_id"),
}

# Tables with two foreign keys to profiles. PostgREST answers an unhinted
# `profiles(...)` embed from these with an error (PGRST201), so the fake does too.
AMBIGUOUS_PROFILE_LINKS = {
    "attendance",
    "invitations",
    "organization_members",
    "room_admissions",
    "room_messages",
}


@dataclass
class Result:
    data: list[dict[str, Any]]
    count: int | None = None


def _value(row: dict[str, Any], column: str) -> Any:
    if "." in column:
        parent, child = column.split(".", 1)
        return (row.get(parent) or {}).get(child)
    return row.get(column)


def _same(a: Any, b: Any) -> bool:
    return None if a is None else str(a) == str(b)


class Query:
    def __init__(self, db: "FakeDb", table: str) -> None:
        self.db, self.table = db, table
        self.filters: list[Any] = []
        self.op, self.payload, self.count = "select", None, False
        self.sort: list[tuple[str, bool]] = []
        self.first_row = 0
        self.max_rows = MAX_ROWS
        self.conflict: list[str] = []
        self.ignore_duplicates = False
        self.embeds: list[tuple[str, str | None]] = []

    # Reading ---------------------------------------------------------------
    def select(self, columns: str = "*", count: str | None = None) -> "Query":
        self.count = count is not None
        self.embeds = []
        for name, hint in re.findall(r"(\w+)(?:!(\w+))?\(", columns):
            hint = None if hint in ("", "inner") else hint
            if name == "profiles" and hint is None and self.table in AMBIGUOUS_PROFILE_LINKS:
                raise AssertionError(
                    f"{self.table}: embed profiles!<column>(...), the link is ambiguous"
                )
            self.embeds.append((name, hint))
        return self

    def _embed(self, row: dict[str, Any]) -> dict[str, Any]:
        out = dict(row)
        for name, hint in self.embeds:
            if name in out or name not in RELATIONS:
                continue
            table, key = RELATIONS[name]
            key = hint or key
            match = [r for r in self.db.tables.get(table, []) if _same(r.get("id"), row.get(key))]
            out[name] = dict(match[0]) if match else None
        return out

    def eq(self, column: str, value: Any) -> "Query":
        self.filters.append(lambda row: _same(_value(row, column), value))
        return self

    @property
    def not_(self) -> "_Not":
        return _Not(self)

    def neq(self, column: str, value: Any) -> "Query":
        self.filters.append(lambda row: not _same(_value(row, column), value))
        return self

    def gte(self, column: str, value: Any) -> "Query":
        self.filters.append(lambda row: str(_value(row, column)) >= str(value))
        return self

    def lte(self, column: str, value: Any) -> "Query":
        self.filters.append(lambda row: str(_value(row, column)) <= str(value))
        return self

    def lt(self, column: str, value: Any) -> "Query":
        self.filters.append(
            lambda row: _value(row, column) is not None and str(_value(row, column)) < str(value)
        )
        return self

    def gt(self, column: str, value: Any) -> "Query":
        self.filters.append(
            lambda row: _value(row, column) is not None and str(_value(row, column)) > str(value)
        )
        return self

    def ilike(self, column: str, pattern: str) -> "Query":
        import re

        parts, i = [], 0
        while i < len(pattern):
            ch = pattern[i]
            if ch == "\\" and i + 1 < len(pattern):
                parts.append(re.escape(pattern[i + 1]))
                i += 2
                continue
            parts.append(".*" if ch == "%" else "." if ch == "_" else re.escape(ch))
            i += 1
        regex = re.compile("^" + "".join(parts) + "$", re.IGNORECASE | re.DOTALL)
        self.filters.append(
            lambda row: (
                _value(row, column) is not None and bool(regex.match(str(_value(row, column))))
            )
        )
        return self

    def in_(self, column: str, values: list[Any]) -> "Query":
        wanted = {str(v) for v in values}
        self.filters.append(lambda row: str(_value(row, column)) in wanted)
        return self

    def is_(self, column: str, value: str) -> "Query":
        if value == "not.null":
            self.filters.append(lambda row: _value(row, column) is not None)
        else:
            self.filters.append(lambda row: _value(row, column) is None)
        return self

    def order(self, column: str, desc: bool = False) -> "Query":
        self.sort.append((column, desc))
        return self

    def limit(self, rows: int) -> "Query":
        self.max_rows = min(rows, MAX_ROWS)
        return self

    def range(self, start: int, end: int) -> "Query":
        self.first_row = start
        return self.limit(end - start + 1)

    # Writing ---------------------------------------------------------------
    def insert(self, rows: Any) -> "Query":
        self.op, self.payload = "insert", rows if isinstance(rows, list) else [rows]
        return self

    def update(self, values: dict[str, Any]) -> "Query":
        self.op, self.payload = "update", values
        return self

    def upsert(self, rows: Any, on_conflict: str = "", ignore_duplicates: bool = False) -> "Query":
        self.op, self.payload = "upsert", rows if isinstance(rows, list) else [rows]
        self.conflict = [c.strip() for c in on_conflict.split(",") if c.strip()]
        self.ignore_duplicates = ignore_duplicates
        return self

    def delete(self) -> "Query":
        self.op = "delete"
        return self

    def _matching(self) -> list[dict[str, Any]]:
        # Filters on an embedded table ("quizzes.org_id") read the embedded row.
        return [
            row
            for row in self.db.tables.setdefault(self.table, [])
            if all(check(self._embed(row) if self.embeds else row) for check in self.filters)
        ]

    async def execute(self) -> Result:
        rows = self.db.tables.setdefault(self.table, [])
        if self.op == "insert":
            added = [self.db.new_row(row, self.table) for row in self.payload]
            rows.extend(added)
            return Result(data=[dict(row) for row in added])
        if self.op == "upsert":
            written = []
            for row in self.payload:
                match = [
                    r for r in rows if all(_same(r.get(c), row.get(c)) for c in self.conflict)
                ]
                if not match:
                    match = [self.db.new_row(row, self.table)]
                    rows.append(match[0])
                elif not self.ignore_duplicates:
                    match[0].update(row)
                written.append(dict(match[0]))
            return Result(data=written)
        matching = self._matching()
        if self.op == "update":
            for row in matching:
                row.update(self.payload)
            return Result(data=[dict(row) for row in matching])
        if self.op == "delete":
            self.db.tables[self.table] = [r for r in rows if r not in matching]
            return Result(data=[dict(row) for row in matching])

        for column, desc in reversed(self.sort):
            matching = sorted(matching, key=lambda r: str(r.get(column)), reverse=desc)
        total = len(matching)
        matching = matching[self.first_row : self.first_row + self.max_rows]
        return Result(
            data=[self._embed(row) for row in matching], count=total if self.count else None
        )


class _Not:
    """`query.not_.is_("column", "null")`: the column has a value."""

    def __init__(self, query: Query) -> None:
        self.query = query

    def is_(self, column: str, value: Any) -> Query:
        if value != "null":
            raise AssertionError("the fake only supports not_.is_(column, 'null')")
        self.query.filters.append(lambda row: _value(row, column) is not None)
        return self.query


class FakeDb:
    """`db.table(name)` like the real client; rows live in `tables`."""

    def __init__(self, tables: dict[str, list[dict[str, Any]]] | None = None) -> None:
        self.tables = tables or {}
        self.auth = _FakeAuth(self)

    def table(self, name: str) -> Query:
        return Query(self, name)

    @staticmethod
    def new_row(row: dict[str, Any], table: str = "") -> dict[str, Any]:
        now = datetime.now(UTC).isoformat()
        # Tables whose id is `bigint generated always as identity` get whole numbers.
        new_id: Any = next(_SERIAL) if table in SERIAL_TABLES else str(uuid.uuid4())
        base = {"id": new_id, "created_at": now, "joined_at": now}
        if table == "recordings":
            base["started_at"] = now
        if table == "bible_notes":
            base["updated_at"] = now
        if table == "support_tickets":
            base["number"] = 1000 + next(_TICKET_NUMBERS)
            base["updated_at"] = now
        if table == "app_errors":
            base["first_seen_at"] = now
            base["last_seen_at"] = now
        return {**base, **TABLE_DEFAULTS.get(table, {}), **row}


class _FakeAdmin:
    """supabase.auth.admin: deleting a user cascades to their profile, like Postgres."""

    def __init__(self, db: "FakeDb") -> None:
        self.db = db
        self.deleted: list[str] = []

    async def delete_user(self, user_id: str) -> None:
        self.deleted.append(user_id)
        for table in ("profiles", "organization_members"):
            key = "id" if table == "profiles" else "profile_id"
            rows = self.db.tables.get(table, [])
            self.db.tables[table] = [r for r in rows if str(r.get(key)) != user_id]


class _FakeFactor:
    def __init__(self, factor_id: str, status: str = "verified") -> None:
        self.id = factor_id
        self.status = status
        self.factor_type = "totp"


class _FakeAdminMfa:
    """supabase.auth.admin.mfa: two-step sign-in methods, kept per user id."""

    def __init__(self) -> None:
        self.factors: dict[str, list[_FakeFactor]] = {}

    def give(self, user_id: str, status: str = "verified") -> None:
        self.factors.setdefault(user_id, []).append(_FakeFactor(str(uuid.uuid4()), status))

    async def list_factors(self, params: dict[str, str]) -> list[_FakeFactor]:
        return list(self.factors.get(params["user_id"], []))

    async def delete_factor(self, params: dict[str, str]) -> None:
        user = params["user_id"]
        self.factors[user] = [f for f in self.factors.get(user, []) if f.id != params["id"]]


class _FakeAuth:
    def __init__(self, db: "FakeDb") -> None:
        self.admin = _FakeAdmin(db)
        self.admin.mfa = _FakeAdminMfa()
