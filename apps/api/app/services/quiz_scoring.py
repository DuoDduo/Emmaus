"""Pure scoring rules for quizzes. No database here, so they are easy to test."""

from app.core.constants import QUIZ_ANSWER_GRACE_MS, QUIZ_MAX_POINTS


def is_within_time(elapsed_ms: float, time_limit_ms: float) -> bool:
    """True if an answer arrived before the limit, plus a little grace for network delay."""
    return 0 <= elapsed_ms <= time_limit_ms + QUIZ_ANSWER_GRACE_MS


def score_answer(*, is_correct: bool, elapsed_ms: float, time_limit_ms: float) -> int:
    """Points for one answer.

    Wrong answers score 0. Correct answers score from 1000 (instant) down to
    500 (at the time limit): speed matters, but being right matters more.
    """
    if not is_correct:
        return 0
    ratio = min(max(elapsed_ms / time_limit_ms, 0.0), 1.0)
    return round(QUIZ_MAX_POINTS * (1 - ratio / 2))
