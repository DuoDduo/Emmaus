"""Church applications: a new church waits for Emmaus staff, who approve or decline it.
Nothing in a waiting church opens until then, and both sides are told by email."""

import pytest

from tests.test_tenancy import ADMIN, GRACE, HOPE_MEMBER, OUTSIDER

STAFF = HOPE_MEMBER
APPLICANT = OUTSIDER
APPLICATION = {
    "name": "Calvary Chapel",
    "slug": "calvary",
    "city": "Lagos",
    "country": "NG",
    "applicantRole": "Senior pastor",
    "websiteUrl": "https://calvary.example.org",
    "applicationNote": "About 120 people on Sundays.",
}


@pytest.fixture
def staff(db):
    db.tables["platform_admins"] = [{"profile_id": str(STAFF.id)}]


def apply(as_user, **changes):
    return as_user(APPLICANT).post("/orgs", json={**APPLICATION, **changes})


def church(db, slug: str) -> dict:
    return next(o for o in db.tables["organizations"] if o["slug"] == slug)


def my_church(as_user, slug: str) -> dict:
    churches = as_user(APPLICANT).get("/me").json()["churches"]
    return next(c for c in churches if c["slug"] == slug)


def test_a_new_church_waits_for_review_and_staff_are_told(as_user, db, staff) -> None:
    response = apply(as_user)
    assert response.status_code == 201
    assert church(db, "calvary")["status"] == "pending"
    assert church(db, "calvary")["applicant_role"] == "Senior pastor"
    assert my_church(as_user, "calvary")["churchStatus"] == "pending"

    blocked = as_user(APPLICANT).get("/orgs/calvary")
    assert blocked.status_code == 403 and "waiting for review" in blocked.text
    assert as_user(APPLICANT).post("/orgs/calvary/invitations", json={}).status_code == 403

    emails = db.tables["email_outbox"]
    assert [e["to_email"] for e in emails] == [STAFF.email]
    assert "Calvary Chapel" in emails[0]["subject"]
    assert db.tables["audit_logs"][-1]["action"] == "church.applied"


def test_one_open_application_at_a_time(as_user, staff) -> None:
    apply(as_user)
    again = apply(as_user, name="Calvary Two", slug="calvary-two")
    assert again.status_code == 409 and "waiting for review" in again.text


def test_the_application_needs_a_city_and_your_role(as_user) -> None:
    body = {"name": "Calvary Chapel", "slug": "calvary"}
    assert as_user(APPLICANT).post("/orgs", json=body).status_code == 422


def test_staff_approve_and_the_church_opens(as_user, db, staff) -> None:
    org_id = apply(as_user).json()["id"]
    approved = as_user(STAFF).post(f"/platform/churches/{org_id}/approve")
    assert approved.status_code == 200 and approved.json()["status"] == "active"
    assert approved.json()["applicantEmail"] == APPLICANT.email

    assert as_user(APPLICANT).get("/orgs/calvary").status_code == 200
    assert my_church(as_user, "calvary")["churchStatus"] == "active"
    told = db.tables["email_outbox"][-1]
    assert told["to_email"] == APPLICANT.email and "approved" in told["subject"]
    assert db.tables["audit_logs"][-1]["action"] == "platform.church_approved"
    bell = as_user(APPLICANT).get("/orgs/calvary/notifications").json()
    assert bell[0]["title"] == "Calvary Chapel is approved"
    assert bell[0]["link"] == "/c/calvary/admin"

    twice = as_user(STAFF).post(f"/platform/churches/{org_id}/approve")
    assert twice.status_code == 409


def test_staff_decline_with_a_reason_the_applicant_sees(as_user, db, staff) -> None:
    org_id = apply(as_user).json()["id"]
    reason = {"reason": "We could not find this church online"}
    declined = as_user(STAFF).post(f"/platform/churches/{org_id}/decline", json=reason)
    assert declined.status_code == 200 and declined.json()["status"] == "declined"

    mine = my_church(as_user, "calvary")
    assert mine["churchStatus"] == "declined" and mine["reviewNote"] == reason["reason"]
    assert "could not find" in db.tables["email_outbox"][-1]["text_body"]
    assert as_user(APPLICANT).get("/orgs/calvary").status_code == 403
    assert apply(as_user, name="Calvary Again", slug="calvary-again").status_code == 201


def test_only_staff_review_and_applications_skip_the_status_switch(as_user, db, staff) -> None:
    org_id = apply(as_user).json()["id"]
    assert as_user(ADMIN).post(f"/platform/churches/{org_id}/approve").status_code == 403
    assert as_user(APPLICANT).post(f"/platform/churches/{org_id}/approve").status_code == 403

    switch = {"status": "active", "reason": "Looks fine"}
    response = as_user(STAFF).patch(f"/platform/churches/{org_id}", json=switch)
    assert response.status_code == 409
    assert church(db, "calvary")["status"] == "pending"

    listed = as_user(STAFF).get("/platform/churches").json()
    assert listed[0]["slug"] == "calvary" and listed[0]["city"] == "Lagos"


def test_staff_churches_open_straight_away(as_user, db, staff) -> None:
    response = as_user(STAFF).post("/orgs", json={**APPLICATION, "slug": "staff-church"})
    assert response.status_code == 201
    assert church(db, "staff-church")["status"] == "active"
    assert db.tables["audit_logs"][-1]["action"] == "church.created"


def test_approving_one_church_leaves_others_alone(as_user, db, staff) -> None:
    org_id = apply(as_user).json()["id"]
    as_user(STAFF).post(f"/platform/churches/{org_id}/approve")
    grace = next(o for o in db.tables["organizations"] if o["id"] == GRACE)
    assert grace["status"] == "active" and grace.get("reviewed_by") is None


DETAILS = {
    "description": "A family church in Ikeja.",
    "contactEmail": "office@calvary.example.org",
    "address": "12 Allen Avenue, Ikeja",
    "phone": "+234 801 234 5678",
    "denomination": "Pentecostal",
}


def test_the_application_keeps_the_church_details_and_staff_see_them(as_user, db, staff) -> None:
    assert apply(as_user, **DETAILS).status_code == 201
    row = church(db, "calvary")
    assert row["address"] == "12 Allen Avenue, Ikeja"
    assert row["phone"] == "+234 801 234 5678"
    assert row["contact_email"] == "office@calvary.example.org"

    listed = as_user(STAFF).get("/platform/churches").json()
    calvary = next(c for c in listed if c["slug"] == "calvary")
    assert calvary["denomination"] == "Pentecostal"
    assert calvary["phone"] == "+234 801 234 5678"


def test_a_phone_number_must_look_like_one(as_user, staff) -> None:
    assert apply(as_user, phone="call me").status_code == 422


def test_admins_edit_the_church_details(as_user, db) -> None:
    changes = {"city": "Abuja", "address": "Plot 4, Wuse II", "phone": "09012345678"}
    response = as_user(ADMIN).patch("/orgs/grace", json={**changes, "denomination": "Baptist"})
    assert response.status_code == 200
    body = response.json()
    assert (body["city"], body["address"], body["denomination"]) == (
        "Abuja",
        "Plot 4, Wuse II",
        "Baptist",
    )
    assert as_user(ADMIN).patch("/orgs/grace", json={"phone": None}).json()["phone"] is None
