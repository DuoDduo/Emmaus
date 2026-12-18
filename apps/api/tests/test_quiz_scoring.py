from app.services.quiz_scoring import is_within_time, score_answer

TIME_LIMIT_MS = 20_000


def score(is_correct: bool, elapsed_ms: float) -> int:
    return score_answer(is_correct=is_correct, elapsed_ms=elapsed_ms, time_limit_ms=TIME_LIMIT_MS)


def test_wrong_answer_scores_zero_however_fast() -> None:
    assert score(False, 0) == 0


def test_instant_correct_answer_scores_full_points() -> None:
    assert score(True, 0) == 1000


def test_correct_answer_halfway_scores_750() -> None:
    assert score(True, 10_000) == 750


def test_correct_answer_never_drops_below_500() -> None:
    assert score(True, 21_000) == 500


def test_answer_inside_the_limit_is_accepted() -> None:
    assert is_within_time(19_999, TIME_LIMIT_MS)


def test_two_seconds_of_grace_for_network_delay() -> None:
    assert is_within_time(21_500, TIME_LIMIT_MS)
    assert not is_within_time(22_500, TIME_LIMIT_MS)


def test_answer_before_the_question_opened_is_rejected() -> None:
    assert not is_within_time(-1, TIME_LIMIT_MS)
