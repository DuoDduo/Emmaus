"""Church logos: who may change one, what counts as a picture, and what can be fetched."""

import pytest

from app.services.logos import MAX_BYTES
from tests.test_tenancy import GRACE, HOPE, MEMBER, PASTOR

URL = "/orgs/grace/logo"
PNG = b"\x89PNG\r\n\x1a\n" + b"picture"
JPEG = b"\xff\xd8\xff\xe0" + b"picture"
WEBP = b"RIFF\x00\x00\x00\x00WEBP" + b"picture"


def path_of(url: str) -> str:
    return url[url.index("/public/logos/") :]


@pytest.mark.parametrize(
    ("data", "kind"), [(PNG, "image/png"), (JPEG, "image/jpeg"), (WEBP, "image/webp")]
)
def test_a_pastor_uploads_a_logo_and_anyone_can_see_it(as_user, fakes, data, kind):
    client = as_user(PASTOR)
    answer = client.put(URL, content=data)
    assert answer.status_code == 200
    url = answer.json()["logoUrl"]
    assert f"/public/logos/{GRACE}/" in url
    seen = client.get(path_of(url))
    assert seen.status_code == 200
    assert seen.content == data
    assert seen.headers["content-type"] == kind
    assert seen.headers["x-content-type-options"] == "nosniff"
    assert "immutable" in seen.headers["cache-control"]


def test_members_and_other_churches_cannot_change_it(as_user, fakes):
    client = as_user(MEMBER)
    assert client.put(URL, content=PNG).status_code == 403
    assert client.delete(URL).status_code == 403
    client = as_user(PASTOR)
    assert client.put("/orgs/hope/logo", content=PNG).status_code in (403, 404)
    assert fakes["r2"].objects == {}


@pytest.mark.parametrize(
    ("data", "status"),
    [
        (b"", 415),
        (b"<svg onload=alert(1)>", 415),
        (b"GIF89a", 415),
        (PNG + b"0" * MAX_BYTES, 413),
    ],
)
def test_only_small_real_pictures_are_kept(as_user, fakes, data, status):
    client = as_user(PASTOR)
    answer = client.put(URL, content=data, headers={"Content-Type": "image/png"})
    assert answer.status_code == status
    assert fakes["r2"].objects == {}


def test_a_new_logo_replaces_the_file_and_removing_deletes_it(as_user, fakes):
    client = as_user(PASTOR)
    first = client.put(URL, content=PNG).json()["logoUrl"]
    second = client.put(URL, content=JPEG).json()["logoUrl"]
    assert first != second
    assert client.get(path_of(first)).status_code == 404
    assert client.get(path_of(second)).status_code == 200
    assert client.delete(URL).json()["logoUrl"] is None
    assert client.get(path_of(second)).status_code == 404
    assert fakes["r2"].objects == {}


def test_a_failed_clean_up_does_not_lose_the_new_logo(as_user, fakes):
    client = as_user(PASTOR)
    client.put(URL, content=PNG)
    fakes["r2"].fail_delete = True
    answer = client.put(URL, content=JPEG)
    assert answer.status_code == 200
    assert client.get(path_of(answer.json()["logoUrl"])).content == JPEG


def test_nothing_else_in_storage_can_be_fetched(as_user, fakes):
    client = as_user(MEMBER)
    fakes["r2"].objects[f"logos/{GRACE}/notes.txt"] = b"private"
    fakes["r2"].objects[f"recordings/{GRACE}/a.mp4"] = b"private"
    for name in ("notes.txt", "a.mp4", "..%2F..%2Frecordings%2Fa.mp4", "0" * 32 + ".png"):
        assert client.get(f"/public/logos/{GRACE}/{name}").status_code == 404
    assert client.get(f"/public/logos/{HOPE}/{'0' * 32}.png").status_code == 404
