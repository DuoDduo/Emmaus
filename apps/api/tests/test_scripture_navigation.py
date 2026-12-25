from tests.test_room import ROOM
from tests.test_tenancy import MEMBER, PASTOR


def test_verse_metadata_is_translation_scoped_and_members_only(as_user, fakes) -> None:
    client = as_user(MEMBER)
    path = "/orgs/grace/bible/verses"
    params = {"book": "JHN", "chapter": 3, "bible": "fake-yor"}
    assert client.get(path, params=params).json()["verses"] == list(range(1, 37))
    assert client.get(path, params={**params, "bible": "unknown"}).status_code == 422
    assert client.get(path, params={**params, "book": "XXX"}).status_code == 422
    assert client.get(path, params={**params, "chapter": 99}).status_code == 404


def test_presentation_rejects_invalid_references_and_translations(as_user, fakes) -> None:
    leader = as_user(PASTOR)
    assert leader.put(f"{ROOM}/scripture", json={"reference": "Notabook 1"}).status_code == 422
    assert (
        leader.put(
            f"{ROOM}/scripture",
            json={
                "reference": "John 3:16",
                "translation": "unknown",
            },
        ).status_code
        == 422
    )
    assert (
        leader.put(
            f"{ROOM}/scripture",
            json={
                "reference": "John 3:16-18",
                "translation": "fake-yor",
            },
        ).status_code
        == 204
    )
    assert (
        as_user(MEMBER)
        .put(
            f"{ROOM}/scripture",
            json={
                "reference": "John 3:19",
            },
        )
        .status_code
        == 403
    )
