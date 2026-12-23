"""Test settings: placeholder values so the app can be built without real services.

Set before `app` is imported; real network calls are never made in these tests.
"""

import os

TEST_ENV = {
    "ENVIRONMENT": "test",
    "SUPABASE_URL": "http://localhost:54321",
    "SUPABASE_SERVICE_ROLE_KEY": "test-service-role-key",
    "LIVEKIT_URL": "wss://test.livekit.cloud",
    "LIVEKIT_API_KEY": "test-key",
    "LIVEKIT_API_SECRET": "test-secret-that-is-long-enough-for-hs256",
    "R2_ACCOUNT_ID": "test-account",
    "R2_ACCESS_KEY_ID": "test-access-key",
    "R2_SECRET_ACCESS_KEY": "test-secret-key",
}

for name, value in TEST_ENV.items():
    os.environ.setdefault(name, value)

import pytest  # noqa: E402  (after the environment is set)

from tests.fakes import (  # noqa: E402
    FakeBible,
    FakeEmail,
    FakeLiveKit,
    FakePayments,
    FakePush,
    FakeR2,
)
from tests.test_tenancy import as_user, db  # noqa: E402, F401  (shared church fixtures)


@pytest.fixture
def fakes(as_user):  # noqa: F811
    """Every outside service replaced by a fake for the duration of one test."""
    from app.api import deps
    from app.main import app
    from app.services.bible import forget_translations

    forget_translations()  # the list of translations is kept in memory between requests
    bag = {
        "email": FakeEmail(),
        "bible": FakeBible(),
        "livekit": FakeLiveKit(),
        "payments": {"paystack": FakePayments("paystack"), "stripe": FakePayments("stripe")},
        "r2": FakeR2(),
        "push": FakePush(),
    }
    app.dependency_overrides[deps.get_r2] = lambda: bag["r2"]
    app.dependency_overrides[deps.get_email_provider] = lambda: bag["email"]
    app.dependency_overrides[deps.get_push_provider] = lambda: bag["push"]
    app.dependency_overrides[deps.get_bible_provider] = lambda: bag["bible"]
    app.dependency_overrides[deps.get_livekit] = lambda: bag["livekit"]
    app.dependency_overrides[deps.get_payment_providers] = lambda: bag["payments"]
    return bag
