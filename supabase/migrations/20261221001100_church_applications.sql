-- New churches are applications: Emmaus staff approve or decline them before they open.
--
-- 'pending' = waiting for review, 'declined' = turned down (kept, with the reason).
-- Existing churches keep their status. The API sets 'pending' on new churches, so the
-- new values are not used in this file (Postgres refuses that inside one transaction).

alter type org_status add value if not exists 'pending';
alter type org_status add value if not exists 'declined';

alter table organizations
  add column city             text check (char_length(city) <= 120),
  add column applicant_role   text check (char_length(applicant_role) <= 80),
  add column application_note text check (char_length(application_note) <= 1000),
  add column review_note      text check (char_length(review_note) <= 500),
  add column reviewed_at      timestamptz,
  add column reviewed_by      uuid references profiles (id) on delete set null;

comment on column organizations.applicant_role is
  'What the person who applied does at the church, e.g. Senior pastor.';
comment on column organizations.review_note is
  'Why staff declined the application. Shown to the applicant.';
