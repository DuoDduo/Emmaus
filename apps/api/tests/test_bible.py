"""Bible references, passage text through the provider, caching and church access."""

import pytest

from app.api import deps
from app.clients.bible import NoBible
from app.core.bible_refs import ReferenceProblem, to_passage_id
from app.main import app
from tests.test_tenancy import MEMBER, OUTSIDER


@pytest.mark.parametrize(
    ("reference", "passage_id"),
    [
        ("Luke 24:13-35", "LUK.24.13-LUK.24.35"),
        ("John 3:16", "JHN.3.16"),
        ("1 Cor 13", "1CO.13"),
        ("I John 4:7-8", "1JN.4.7-1JN.4.8"),
        ("Ps 23:1-6", "PSA.23.1-PSA.23.6"),
        ("psalm 23", "PSA.23"),
        ("John 3:16-4:2", "JHN.3.16-JHN.4.2"),
        ("Song of Solomon 2:1", "SNG.2.1"),
        ("Rev. 21:1–4", "REV.21.1-REV.21.4"),
    ],
)
def test_references_become_passage_ids(reference: str, passage_id: str) -> None:
    assert to_passage_id(reference) == passage_id


@pytest.mark.parametrize("reference", ["", "Hezekiah 1:1", "John", "Luke 24:35-13"])
def test_unclear_references_are_refused_with_a_hint(reference: str) -> None:
    with pytest.raises(ReferenceProblem):
        to_passage_id(reference)


def test_members_get_passage_text_and_copyright(as_user, fakes) -> None:
    response = as_user(MEMBER).get("/orgs/grace/bible/passage", params={"ref": "Luke 24:13-15"})
    assert response.status_code == 200
    body = response.json()
    assert body["text"].startswith("[13] Two of them")
    assert body["copyright"] == "Test translation, public domain"
    assert body["passageId"] == "LUK.24.13-LUK.24.15"


def test_passages_are_cached(as_user, fakes) -> None:
    client = as_user(MEMBER)
    first = client.get("/orgs/grace/bible/passage", params={"ref": "Luke 24:13-15"}).json()
    second = client.get("/orgs/grace/bible/passage", params={"ref": "Lk 24:13-15"}).json()
    assert first["cached"] is False and second["cached"] is True
    assert fakes["bible"].calls == ["LUK.24.13-LUK.24.15"]


def test_unknown_passages_and_bad_references_are_clear_errors(as_user, fakes) -> None:
    client = as_user(MEMBER)
    missing = client.get("/orgs/grace/bible/passage", params={"ref": "Jude 1:99"})
    assert missing.status_code == 404
    bad = client.get("/orgs/grace/bible/passage", params={"ref": "Hezekiah 1:1"})
    assert bad.status_code == 422 and "Unknown book" in bad.json()["error"]["message"]


def test_without_a_key_the_api_says_so_and_never_invents_text(as_user, fakes) -> None:
    app.dependency_overrides[deps.get_bible_provider] = lambda: NoBible()
    response = as_user(MEMBER).get("/orgs/grace/bible/passage", params={"ref": "John 3:16"})
    assert response.status_code == 503
    assert "API_BIBLE_KEY" in response.json()["error"]["message"]


def test_outsiders_cannot_use_a_churchs_bible(as_user, fakes) -> None:
    response = as_user(OUTSIDER).get("/orgs/grace/bible/passage", params={"ref": "John 3:16"})
    assert response.status_code == 403
