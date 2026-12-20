"""HTTP-level checks that need no database: health, sign-in guard, error shape,
and the rules inside the request models."""

import base64
import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import get_settings
from app.main import app
from app.schemas.common import AuthUser
from app.schemas.quiz import QuestionCreate
from app.schemas.session import SessionCreate
from app.services.room import create_room_token

# No `with` block, so the lifespan (real clients) does not run.
client = TestClient(app)

ADA = AuthUser(id="00000000-0000-0000-0000-000000000002", display_name="Ada")


def jwt_claims(token: str) -> dict:
    payload = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))


def test_health_needs_no_sign_in() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/me"),
        ("post", "/orgs"),
        ("get", "/orgs/grace"),
        ("get", "/orgs/grace/members"),
        ("get", "/orgs/grace/sessions"),
        ("get", "/orgs/grace/quizzes?sessionId=00000000-0000-0000-0000-000000000001"),
        ("post", "/orgs/grace/sessions/00000000-0000-0000-0000-000000000001/cancel"),
        ("get", "/orgs/grace/invitations"),
        ("get", "/orgs/grace/audit"),
    ],
)
def test_church_routes_ask_for_sign_in(method: str, path: str) -> None:
    response = getattr(client, method)(path)
    assert response.status_code == 401
    assert response.json() == {"error": {"message": "Please sign in to continue"}}


def test_unknown_route_uses_the_shared_error_shape() -> None:
    response = client.get("/nowhere")
    assert response.status_code == 404
    assert "message" in response.json()["error"]


def test_session_must_end_after_it_starts() -> None:
    with pytest.raises(ValidationError, match="end time must be after"):
        SessionCreate(
            title="Evening study",
            starts_at="2026-12-20T19:00:00+00:00",
            ends_at="2026-12-20T18:00:00+00:00",
        )


def test_session_accepts_camel_case_json() -> None:
    session = SessionCreate.model_validate(
        {"title": "Evening study", "startsAt": "2026-12-20T19:00:00+00:00"}
    )
    assert session.kind == "study"
    assert session.waiting_room is True


def test_correct_answer_must_be_one_of_the_options() -> None:
    with pytest.raises(ValidationError, match="must be one of the options"):
        QuestionCreate(
            prompt="Where were they walking?", options=["Emmaus", "Jericho"], correct_index=2
        )


def test_livestream_members_watch_but_cannot_publish() -> None:
    join = create_room_token(get_settings(), ADA, "member", "room_test", "livestream")
    video = jwt_claims(join.token)["video"]
    assert join.url == "wss://test.livekit.cloud"
    assert video["room"] == "room_test"
    assert video.get("canPublish") is False
    assert not video.get("roomAdmin")


def test_church_leaders_can_publish_and_manage_the_room() -> None:
    join = create_room_token(get_settings(), ADA, "pastor", "room_test", "livestream")
    claims = jwt_claims(join.token)
    assert claims["video"]["canPublish"] is True
    assert claims["video"]["roomAdmin"] is True
    assert json.loads(claims["metadata"]) == {"role": "pastor"}
