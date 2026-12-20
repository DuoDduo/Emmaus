"""Church addresses: /c/{slug}. Must match the check in the organizations table."""

import re
import unicodedata

SLUG_PATTERN = r"^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$"
_SLUG_RE = re.compile(SLUG_PATTERN)

# Words that would read as part of Emmaus itself rather than a church.
RESERVED_SLUGS = frozenset(
    {
        "admin",
        "api",
        "app",
        "c",
        "emmaus",
        "help",
        "new",
        "platform",
        "register",
        "settings",
        "sign-in",
        "sign-up",
        "support",
        "www",
    }
)


def slug_from_name(name: str) -> str:
    """'Grace Chapel, Lagos' -> 'grace-chapel-lagos'. May still need checking."""
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")
    return slug[:40].rstrip("-")


def slug_problem(slug: str) -> str | None:
    """None if the slug is usable (apart from being taken), else why not."""
    if not _SLUG_RE.match(slug):
        return "Use 3 to 40 lowercase letters, numbers and hyphens"
    if slug in RESERVED_SLUGS:
        return "That address is reserved"
    if "--" in slug:
        return "Use single hyphens only"
    return None
