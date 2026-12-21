"""The church permission rules in app/core/permissions.py and slug rules."""

import pytest

from app.core.permissions import (
    has_role,
    refusal_to_assign_role,
    refusal_to_invite,
    refusal_to_remove,
)
from app.core.slugs import slug_from_name, slug_problem
from app.services.invitations import mask_email


def test_roles_rank_from_member_to_owner() -> None:
    assert has_role("owner", "admin")
    assert has_role("pastor", "leader")
    assert not has_role("leader", "pastor")
    assert not has_role("member", "leader")


@pytest.mark.parametrize(
    ("actor", "current", "new", "allowed"),
    [
        ("admin", "member", "leader", True),
        ("admin", "leader", "pastor", True),
        ("admin", "member", "admin", False),  # only owners make admins
        ("admin", "admin", "member", False),  # only owners unmake admins
        ("owner", "member", "admin", True),
        ("owner", "admin", "member", True),
        ("owner", "member", "owner", False),  # ownership is transferred, not assigned
        ("pastor", "member", "leader", True),  # pastors manage members and leaders
        ("pastor", "leader", "member", True),
        ("pastor", "member", "pastor", False),  # only admins make pastors
        ("pastor", "pastor", "member", False),  # only admins unmake pastors
        ("pastor", "member", "admin", False),
        ("leader", "member", "leader", False),
    ],
)
def test_who_may_change_roles(actor: str, current: str, new: str, allowed: bool) -> None:
    assert (refusal_to_assign_role(actor, current, new) is None) == allowed


@pytest.mark.parametrize(
    ("actor", "target", "is_self", "allowed"),
    [
        ("member", "member", True, True),  # anyone may leave
        ("owner", "owner", True, False),  # owner must transfer first
        ("admin", "member", False, True),
        ("admin", "admin", False, False),
        ("owner", "admin", False, True),
        ("admin", "owner", False, False),
        ("pastor", "member", False, True),  # pastors remove members and leaders
        ("pastor", "leader", False, True),
        ("pastor", "pastor", False, False),  # only admins remove pastors
        ("pastor", "admin", False, False),
        ("leader", "member", False, False),
    ],
)
def test_who_may_remove_members(actor: str, target: str, is_self: bool, allowed: bool) -> None:
    assert (refusal_to_remove(actor, target, is_self=is_self) is None) == allowed


def test_who_may_invite() -> None:
    assert refusal_to_invite("admin", "leader") is None
    assert refusal_to_invite("admin", "admin") is not None
    assert refusal_to_invite("owner", "admin") is None
    assert refusal_to_invite("owner", "owner") is not None
    assert refusal_to_invite("pastor", "member") is None
    assert refusal_to_invite("pastor", "leader") is None
    assert refusal_to_invite("pastor", "pastor") is not None
    assert refusal_to_invite("admin", "pastor") is None
    assert refusal_to_invite("leader", "member") is not None


@pytest.mark.parametrize(
    ("slug", "ok"),
    [
        ("grace-chapel", True),
        ("rccg-lagos-2", True),
        ("ab", False),  # too short
        ("Grace", False),  # uppercase
        ("-grace", False),
        ("grace--chapel", False),
        ("admin", False),  # reserved
        ("a" * 41, False),
    ],
)
def test_church_addresses(slug: str, ok: bool) -> None:
    assert (slug_problem(slug) is None) == ok


def test_slug_suggested_from_a_name() -> None:
    assert slug_from_name("Grace Chapel, Lagos!") == "grace-chapel-lagos"
    assert slug_from_name("Église Saint-Paul") == "eglise-saint-paul"


def test_invitation_emails_are_masked() -> None:
    assert mask_email("joseph@example.com") == "j*****@example.com"
    assert mask_email("a@b.co") == "a*@b.co"
