"""A church's own wording for the emails and notices Emmaus sends for it."""

from app.schemas.common import ApiModel
from app.schemas.organization import Email, _text


class MessageTemplate(ApiModel):
    """A title (also the email subject) and a body. Empty means the Emmaus default."""

    title: _text(160) | None = None
    body: _text(1000) | None = None


class MessageSettings(ApiModel):
    """GET and PUT /orgs/{slug}/message-settings (admins).

    Texts may use {name} (the person's first name), {church}, and in session messages
    {session} (its title) and {when} (its start, in the church's time zone).
    """

    sender_name: _text(70) | None = None
    reply_to: Email | None = None
    greeting: _text(120) | None = None
    signature: _text(500) | None = None
    reminder: MessageTemplate = MessageTemplate()
    cancelled: MessageTemplate = MessageTemplate()
