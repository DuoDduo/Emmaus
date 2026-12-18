from uuid import UUID

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from app.core.constants import MemberRole


class ApiModel(BaseModel):
    """Base for every request and response model.

    Reads snake_case database rows directly and writes camelCase JSON.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class AuthUser(ApiModel):
    """The signed-in member, attached to each request by `get_current_user`."""

    id: UUID
    role: MemberRole
    display_name: str

    @property
    def is_leader(self) -> bool:
        return self.role in ("leader", "admin")
