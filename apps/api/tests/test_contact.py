"""The public contact form: reaches the Emmaus inbox, answers go to the writer, no floods."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import contact

FORM = {
    "name": "Olu Ade",
    "email": "Olu@Example.com",
    "church": "Grace",
    "topic": "A question",
    "message": "Can we <b>join</b>?\nThank you.",
}


@pytest.fixture
def send(as_user, db):
    from tests.test_tenancy import MEMBER

    as_user(MEMBER)  # puts the test database in place; no sign-in is sent below
    return lambda **changes: TestClient(app).post("/public/contact", json={**FORM, **changes})


def test_a_message_is_queued_for_the_inbox_with_replies_to_the_writer(send, db) -> None:
    assert send().status_code == 202
    (email,) = db.tables["email_outbox"]
    assert email["to_email"] == "emmaushq@outlook.com"
    assert email["reply_to"] == "olu@example.com"
    assert email["subject"] == "Emmaus website: A question (Olu Ade)"
    assert "&lt;b&gt;join&lt;/b&gt;" in email["html_body"] and "<b>" not in email["html_body"]
    assert "Can we <b>join</b>?" in email["text_body"]


def test_the_same_message_twice_is_sent_once(send, db) -> None:
    assert send().status_code == send().status_code == 202
    assert len(db.tables["email_outbox"]) == 1


@pytest.mark.parametrize(
    "bad",
    [
        {"email": "not-an-email"},
        {"name": "Olu\nBcc: x@example.com"},
        {"name": " "},
        {"message": "hi"},
        {"message": "x" * 3001},
        {"topic": "Anything else"},
    ],
)
def test_bad_input_is_refused(send, db, bad) -> None:
    assert send(**bad).status_code == 422
    assert not db.tables.get("email_outbox")


def test_robots_are_dropped_quietly(send, db) -> None:
    assert send(website="https://spam.example").status_code == 202
    assert not db.tables.get("email_outbox")


def test_floods_are_refused(send, db, monkeypatch) -> None:
    for number in range(contact.PER_PERSON_AN_HOUR):
        assert send(message=f"Message {number}").status_code == 202
    assert send(message="One more").status_code == 429
    assert send(message="Someone else", email="b@example.com").status_code == 202
    monkeypatch.setattr(contact, "TOTAL_AN_HOUR", 4)
    assert send(message="Too many in all", email="c@example.com").status_code == 429
