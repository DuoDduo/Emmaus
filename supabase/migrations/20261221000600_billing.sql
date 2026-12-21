-- =============================================================================
-- Billing: one row per payment attempt. A plan changes only after the API has
-- verified the payment with the provider (never on the browser's word alone).
-- Webhooks are stored once each in billing_events (unique provider + event id).
-- =============================================================================

create type checkout_status as enum ('pending', 'paid', 'failed');

create table payment_checkouts (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organizations (id) on delete cascade,
  plan_id      text not null references plans (id),
  provider     text not null check (provider in ('paystack', 'stripe')),
  reference    text not null unique check (char_length(reference) <= 100),
  provider_ref text check (char_length(provider_ref) <= 200),
  amount_minor bigint not null check (amount_minor >= 0),
  currency     text not null check (currency ~ '^[A-Z]{3}$'),
  status       checkout_status not null default 'pending',
  created_by   uuid references profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  paid_at      timestamptz
);

create index payment_checkouts_org_idx on payment_checkouts (org_id, created_at desc);

alter table payment_checkouts enable row level security;
-- No policies: read and written only by the API.
