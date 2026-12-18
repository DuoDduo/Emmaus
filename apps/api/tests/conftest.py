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
