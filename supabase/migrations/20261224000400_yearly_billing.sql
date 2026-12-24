-- =============================================================================
-- Paying by the month or by the year, the first prices, and new limits.
--
-- Each payment, and the plan it buys, now says which of the two it was. Everything
-- already stored counts as monthly.
--
-- Prices are in the smallest unit (kobo): 3000000 is 30,000 naira. A year costs ten
-- months, so two are free. Prices already set by hand are kept.
--
-- An hour of recorded video takes about 0.55 GB and an hour of sound about 0.03 GB, so
-- 25 GB is about 45 hours of video. Limits already changed by hand are kept.
--
-- Run this BEFORE the release that uses it. Safe to run twice; nothing is deleted.
-- =============================================================================

alter table payment_checkouts
  add column if not exists billing_period text not null default 'monthly'
  check (billing_period in ('monthly', 'yearly'));

alter table subscriptions
  add column if not exists billing_period text not null default 'monthly'
  check (billing_period in ('monthly', 'yearly'));

update plans set prices = '{"NGN": {"monthly": 3000000, "yearly": 30000000}}'::jsonb
where id = 'growth' and prices = '{}'::jsonb;

update plans set prices = '{"NGN": {"monthly": 8000000, "yearly": 80000000}}'::jsonb
where id = 'church' and prices = '{}'::jsonb;

update plans set limits = limits || '{"storage_gb": 2}'::jsonb
where id = 'free' and limits ->> 'storage_gb' = '5';

update plans set limits = limits || '{"storage_gb": 25}'::jsonb
where id = 'growth' and limits ->> 'storage_gb' = '50';

update plans set limits = limits || '{"storage_gb": 100}'::jsonb
where id = 'church' and limits ->> 'storage_gb' = '500';

update plans set limits = limits || '{"storage_gb": 500}'::jsonb
where id = 'enterprise' and limits ->> 'storage_gb' is null;

-- Members: 200, 500, 2,000, then no limit.
update plans set limits = limits || '{"members": 200}'::jsonb
where id = 'free' and limits ->> 'members' = '50';

update plans set limits = limits || '{"members": 500}'::jsonb
where id = 'growth' and limits ->> 'members' = '300';

-- The job that warns churches before a plan runs out looks these up.
create index if not exists subscriptions_period_end_idx
  on subscriptions (current_period_end) where current_period_end is not null;
