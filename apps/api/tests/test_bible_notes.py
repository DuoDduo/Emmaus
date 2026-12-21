"""Personal Bible notes: private to their writer, checked references, church isolation."""

from tests.test_tenancy import GRACE, HOPE, HOPE_MEMBER, MEMBER, OUTSIDER, PASTOR

BASE = "/orgs/grace/bible/notes"
HOPE_NOTE = "9c000000-0000-0000-0000-000000000003"


def test_members_keep_notes_and_bookmarks(as_user, db) -> None:
    note = as_user(MEMBER).post(BASE, json={"reference": "Luke 24:13-15", "body": "Hearts burn"})
    assert note.status_code == 201
    assert note.json()["passageId"] == "LUK.24.13-LUK.24.15"
    mark = as_user(MEMBER).post(BASE, json={"reference": "Psalm 23"})
    assert mark.status_code == 201 and mark.json()["body"] is None

    mine = as_user(MEMBER).get(BASE).json()
    assert {n["reference"] for n in mine} == {"Luke 24:13-15", "Psalm 23"}
    one = as_user(MEMBER).get(BASE, params={"ref": "luke 24:13-15"}).json()
    assert [n["body"] for n in one] == ["Hearts burn"]

    edited = as_user(MEMBER).patch(f"{BASE}/{note.json()['id']}", json={"body": "Burning"})
    assert edited.json()["body"] == "Burning"
    assert as_user(MEMBER).delete(f"{BASE}/{mark.json()['id']}").status_code == 204
    assert len(db.tables["bible_notes"]) == 1
    assert db.tables["bible_notes"][0]["org_id"] == GRACE


def test_a_reference_that_cannot_be_read_is_refused(as_user) -> None:
    response = as_user(MEMBER).post(BASE, json={"reference": "Hezekiah 4:1"})
    assert response.status_code == 422
    assert "Unknown book" in response.json()["error"]["message"]


def test_notes_are_private_even_from_pastors(as_user) -> None:
    note = as_user(MEMBER).post(BASE, json={"reference": "John 3:16", "body": "Mine"}).json()
    assert as_user(PASTOR).get(BASE).json() == []
    assert as_user(PASTOR).patch(f"{BASE}/{note['id']}", json={"body": "x"}).status_code == 404
    assert as_user(PASTOR).delete(f"{BASE}/{note['id']}").status_code == 404


def test_notes_stay_in_their_church(as_user, db) -> None:
    db.tables["bible_notes"] = [
        {
            "id": HOPE_NOTE,
            "org_id": HOPE,
            "profile_id": str(HOPE_MEMBER.id),
            "reference": "John 1:1",
            "passage_id": "JHN.1.1",
            "body": "Hope note",
            "created_at": "2026-12-20T00:00:00Z",
            "updated_at": "2026-12-20T00:00:00Z",
        }
    ]
    assert as_user(MEMBER).get(BASE).json() == []
    assert as_user(MEMBER).delete(f"{BASE}/{HOPE_NOTE}").status_code == 404
    assert as_user(OUTSIDER).get(BASE).status_code == 403
    assert as_user(HOPE_MEMBER).get("/orgs/hope/bible/notes").json()[0]["body"] == "Hope note"
