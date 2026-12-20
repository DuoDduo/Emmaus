"""Who may do what inside a church.

Pure functions with no database access, so the rules are easy to read and test.
Each `refusal_*` function returns None when the action is allowed, or a sentence
explaining why not, which the API sends back as the error message.
"""

from app.core.constants import ORG_ROLE_RANK, OrgRole


def has_role(role: OrgRole, minimum: OrgRole) -> bool:
    """True if `role` is `minimum` or higher (member < leader < pastor < admin < owner)."""
    return ORG_ROLE_RANK[role] >= ORG_ROLE_RANK[minimum]


def refusal_to_assign_role(actor: OrgRole, current: OrgRole, new: OrgRole) -> str | None:
    """Changing another member's role.

    - Admins can set member, leader and pastor, on people who are not admins.
    - Only the owner can make or unmake admins.
    - Nobody becomes owner this way; ownership is transferred on its own.
    """
    if not has_role(actor, "admin"):
        return "Only church admins can change roles"
    if new == "owner" or current == "owner":
        return "Ownership is changed with Transfer ownership, not here"
    if actor != "owner" and (new == "admin" or current == "admin"):
        return "Only the church owner can add or remove admins"
    return None


def refusal_to_remove(actor: OrgRole, target: OrgRole, *, is_self: bool) -> str | None:
    """Removing someone from a church, or leaving it yourself."""
    if is_self:
        if target == "owner":
            return "Transfer ownership to someone else before leaving"
        return None
    if not has_role(actor, "admin"):
        return "Only church admins can remove members"
    if target == "owner":
        return "The owner cannot be removed"
    if target == "admin" and actor != "owner":
        return "Only the church owner can remove an admin"
    return None


def refusal_to_invite(actor: OrgRole, role: OrgRole) -> str | None:
    """Inviting someone with a given role."""
    if not has_role(actor, "admin"):
        return "Only church admins can invite people"
    if role == "owner":
        return "Nobody can be invited as owner"
    if role == "admin" and actor != "owner":
        return "Only the church owner can invite admins"
    return None
