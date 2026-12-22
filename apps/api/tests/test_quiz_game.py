"""The quiz as a game: after each question everyone sees the right answer, how many
picked each option and who is on top; the end shows the final board for the
celebration. Ready-made Bible quizzes can be added in one tap."""

from datetime import UTC, datetime, timedelta

from app.core.quiz_templates import TEMPLATES
from tests.test_tenancy import ADMIN, MEMBER, OWNER, PASTOR, SESSION_GRACE

QUIZZES = "/orgs/grace/quizzes"


def questions_of(db, quiz_id: str) -> list[dict]:
    rows = [q for q in db.tables["quiz_questions"] if q["quiz_id"] == quiz_id]
    return sorted(rows, key=lambda q: q["position"])


def make_quiz(as_user, db, questions: int = 2) -> dict:
    body = {
        "sessionId": SESSION_GRACE,
        "title": "Emmaus quiz",
        "questions": [
            {"prompt": f"Question {n}?", "options": ["A", "B", "C"], "correctIndex": 1}
            for n in range(questions)
        ],
    }
    quiz_id = as_user(PASTOR).post(QUIZZES, json=body).json()["id"]
    return {"id": quiz_id, "questions": questions_of(db, quiz_id)}


def open_and_answer(as_user, question_id: str, answers: list) -> None:
    assert as_user(PASTOR).post(f"{QUIZZES}/questions/{question_id}/open").status_code == 200
    for user, choice in answers:
        response = as_user(user).post(
            f"{QUIZZES}/questions/{question_id}/answers", json={"choiceIndex": choice}
        )
        assert response.status_code == 201


def time_up(db, question_id: str) -> None:
    row = next(q for q in db.tables["quiz_questions"] if q["id"] == question_id)
    row["opened_at"] = (datetime.now(UTC) - timedelta(minutes=5)).isoformat()


def test_members_wait_for_the_clock_before_results(as_user, db) -> None:
    quiz = make_quiz(as_user, db)
    first = quiz["questions"][0]["id"]
    open_and_answer(as_user, first, [(MEMBER, 1)])
    early = as_user(MEMBER).get(f"{QUIZZES}/questions/{first}/results")
    assert early.status_code == 409
    assert as_user(PASTOR).get(f"{QUIZZES}/questions/{first}/results").status_code == 200


def test_results_after_each_question(as_user, db) -> None:
    quiz = make_quiz(as_user, db)
    first, second = (q["id"] for q in quiz["questions"])
    open_and_answer(as_user, first, [(MEMBER, 1), (ADMIN, 0)])
    time_up(db, first)
    results = as_user(MEMBER).get(f"{QUIZZES}/questions/{first}/results").json()
    assert results["correctIndex"] == 1
    assert results["counts"] == [1, 1, 0] and results["answered"] == 2
    assert [e["displayName"] for e in results["leaderboard"]][0] == MEMBER.display_name
    me = results["me"]
    assert me["correct"] is True and me["rank"] == 1 and me["streak"] == 1
    assert me["points"] > 0 and results["isLast"] is False

    # ADMIN catches up on question 2 and moves up from 2nd; MEMBER misses it.
    open_and_answer(as_user, second, [(ADMIN, 1), (MEMBER, 2)])
    time_up(db, second)
    after = as_user(ADMIN).get(f"{QUIZZES}/questions/{second}/results").json()
    assert after["isLast"] is True
    board = {e["displayName"]: e for e in after["leaderboard"]}
    assert board[ADMIN.display_name]["previousRank"] == 2
    member = as_user(MEMBER).get(f"{QUIZZES}/questions/{second}/results").json()["me"]
    assert member["correct"] is False and member["points"] == 0 and member["streak"] == 0


def test_the_final_board_for_the_celebration(as_user, db) -> None:
    quiz = make_quiz(as_user, db, questions=1)
    first = quiz["questions"][0]["id"]
    open_and_answer(as_user, first, [(MEMBER, 1), (ADMIN, 1), (OWNER, 0)])
    path = f"{QUIZZES}/{quiz['id']}/standings"
    assert as_user(MEMBER).get(path).status_code == 409
    assert as_user(PASTOR).post(f"{QUIZZES}/{quiz['id']}/close").status_code == 204
    standings = as_user(MEMBER).get(path).json()
    assert standings["players"] == 3 and standings["questions"] == 1
    assert [e["rank"] for e in standings["leaderboard"]] == [1, 2, 3]
    assert standings["me"]["rank"] in (1, 2)
    assert standings["me"]["correct"] == 1


def test_leaders_see_how_many_have_answered(as_user, db) -> None:
    quiz = make_quiz(as_user, db, questions=1)
    first = quiz["questions"][0]["id"]
    open_and_answer(as_user, first, [(MEMBER, 0), (ADMIN, 1)])
    progress = as_user(PASTOR).get(f"{QUIZZES}/questions/{first}/progress").json()
    assert progress == {"answered": 2}
    assert as_user(MEMBER).get(f"{QUIZZES}/questions/{first}/progress").status_code == 403


def test_ready_made_quizzes(as_user, db) -> None:
    listed = as_user(PASTOR).get(f"{QUIZZES}/templates").json()
    assert {t["id"] for t in listed} == {t["id"] for t in TEMPLATES}
    made = as_user(PASTOR).post(
        f"{QUIZZES}/from-template",
        json={"sessionId": SESSION_GRACE, "templateId": "road-to-emmaus"},
    )
    assert made.status_code == 201 and made.json()["status"] == "draft"
    assert len(questions_of(db, made.json()["id"])) == 8
    missing = as_user(PASTOR).post(
        f"{QUIZZES}/from-template", json={"sessionId": SESSION_GRACE, "templateId": "nope"}
    )
    assert missing.status_code == 404
    assert as_user(MEMBER).get(f"{QUIZZES}/templates").status_code == 403


def test_every_ready_made_answer_is_one_of_its_options() -> None:
    for template in TEMPLATES:
        for question in template["questions"]:
            assert 0 <= question["correct_index"] < len(question["options"])
            assert len(set(question["options"])) == len(question["options"])


def test_the_quiz_report(as_user, db) -> None:
    from tests.test_tenancy import GRACE

    quiz = make_quiz(as_user, db, questions=2)
    first, second = (q["id"] for q in quiz["questions"])
    open_and_answer(as_user, first, [(MEMBER, 1), (ADMIN, 0)])
    open_and_answer(as_user, second, [(MEMBER, 1), (ADMIN, 2)])
    # OWNER was in the room but answered nothing.
    db.tables.setdefault("attendance", []).append(
        {
            "org_id": GRACE,
            "session_id": SESSION_GRACE,
            "profile_id": str(OWNER.id),
            "profiles": {"display_name": OWNER.display_name},
        }
    )
    path = f"{QUIZZES}/{quiz['id']}/report"
    assert as_user(MEMBER).get(path).status_code == 409

    report = as_user(PASTOR).get(path).json()
    assert report["questions"] == 2 and report["passMark"] == 1
    assert report["attempted"] == 2 and report["passed"] == 1
    people = {p["displayName"]: p for p in report["people"]}
    assert people[MEMBER.display_name]["passed"] is True
    assert people[MEMBER.display_name]["correct"] == 2
    assert people[ADMIN.display_name]["passed"] is False
    assert people[ADMIN.display_name]["answered"] == 2
    assert [p["displayName"] for p in report["didNotPlay"]] == [OWNER.display_name]
    assert report["review"][0]["counts"] == [1, 1, 0]
    assert report["review"][0]["correctCount"] == 1

    assert as_user(PASTOR).post(f"{QUIZZES}/{quiz['id']}/close").status_code == 204
    mine = as_user(MEMBER).get(path).json()
    assert mine["people"] == [] and mine["didNotPlay"] == []
    assert mine["me"]["passed"] is True and mine["passed"] == 1
    assert [q["myChoice"] for q in mine["review"]] == [1, 1]
