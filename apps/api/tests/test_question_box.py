"""The question box: questions sent in for whoever leads the study, kept apart from the
chat. Members and guests ask (with or without their name) and vote; leaders mark
answered or hide."""

from tests.test_guests import ask as guest_request
from tests.test_guests import grace_session, guest_call, link
from tests.test_tenancy import ADMIN, MEMBER, OUTSIDER, PASTOR, SESSION_GRACE, SESSION_HOPE

BOX = f"/orgs/grace/sessions/{SESSION_GRACE}/questions"


def ask(as_user, user, body: str, anonymous: bool = False) -> dict:
    response = as_user(user).post(BOX, json={"body": body, "anonymous": anonymous})
    assert response.status_code == 201, response.text
    return response.json()


def test_members_ask_and_the_most_wanted_come_first(as_user, db) -> None:
    first = ask(as_user, MEMBER, "Why did they not recognise him?")
    second = ask(as_user, ADMIN, "Where is Emmaus today?")
    for user in (MEMBER, PASTOR):
        assert (
            as_user(user).put(f"{BOX}/{second['id']}/vote", json={"voted": True}).status_code
            == 200
        )
    # Voting twice still counts once.
    again = as_user(PASTOR).put(f"{BOX}/{second['id']}/vote", json={"voted": True}).json()
    assert again["votes"] == 2 and again["voted"] is True
    listed = as_user(MEMBER).get(BOX).json()
    assert [q["id"] for q in listed] == [second["id"], first["id"]]
    assert listed[1]["isMine"] is True and listed[1]["authorName"] == MEMBER.display_name


def test_asking_without_a_name_hides_it_from_everyone(as_user, db) -> None:
    question = ask(as_user, MEMBER, "Is doubt a sin?", anonymous=True)
    assert question["authorName"] is None and question["isMine"] is True
    seen_by_leader = as_user(PASTOR).get(BOX).json()[0]
    assert seen_by_leader["authorName"] is None and seen_by_leader["isMine"] is False


def test_leaders_mark_answered_and_hide(as_user, db) -> None:
    question = ask(as_user, MEMBER, "What does Emmaus mean?")
    path = f"{BOX}/{question['id']}"
    assert as_user(MEMBER).patch(path, json={"status": "answered"}).status_code == 403
    answered = as_user(PASTOR).patch(path, json={"status": "answered"}).json()
    assert answered["status"] == "answered" and answered["answeredAt"]
    assert as_user(MEMBER).delete(path).status_code == 409  # answered questions stay
    as_user(PASTOR).patch(path, json={"status": "hidden"})
    assert as_user(MEMBER).get(BOX).json() == []
    assert len(as_user(PASTOR).get(BOX).json()) == 1


def test_people_take_back_only_their_own(as_user, db) -> None:
    question = ask(as_user, MEMBER, "Can I ask this later?")
    assert as_user(ADMIN).delete(f"{BOX}/{question['id']}").status_code == 403
    assert as_user(MEMBER).delete(f"{BOX}/{question['id']}").status_code == 204
    assert as_user(MEMBER).get(BOX).json() == []


def test_too_many_at_once_is_slowed_down(as_user, db) -> None:
    for n in range(3):
        ask(as_user, MEMBER, f"Question number {n}")
    response = as_user(MEMBER).post(BOX, json={"body": "One more question"})
    assert response.status_code == 429


def test_guests_use_the_same_box(as_user, db, fakes) -> None:
    token = link(as_user, db)
    grace_session(db)["waiting_room"] = False
    guest = guest_request(as_user(OUTSIDER), token, name="Tunde").json()
    sent = guest_call(
        as_user(OUTSIDER), token, guest, "/questions", json={"body": "How do I join the church?"}
    )
    assert sent.status_code == 201
    assert sent.json()["authorName"] == "Tunde (guest)" and sent.json()["isGuest"] is True
    member_view = as_user(MEMBER).get(BOX).json()
    assert member_view[0]["body"] == "How do I join the church?"
    voted = guest_call(
        as_user(OUTSIDER),
        token,
        guest,
        f"/questions/{member_view[0]['id']}/vote",
        method="put",
        json={"voted": True},
    )
    assert voted.json()["votes"] == 1


def test_the_box_stays_inside_one_church(as_user) -> None:
    other = f"/orgs/grace/sessions/{SESSION_HOPE}/questions"
    assert as_user(MEMBER).get(other).status_code == 404
    assert as_user(OUTSIDER).get(BOX).status_code == 403
