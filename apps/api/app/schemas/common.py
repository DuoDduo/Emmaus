from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    """Base for every request and response model.

    Reads snake_case database rows directly and writes camelCase JSON.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class AuthUser(ApiModel):
    """The signed-in person, attached to each request by `get_current_user`.

    Roles are not here: they belong to a church (see OrgContext in app/api/deps.py).
    """

    id: UUID
    display_name: str
    email: str | None = None
    # How this sign-in was checked: "aal2" once a two-step code was entered. Staff need it.
    aal: str = Field(default="aal1", exclude=True)
