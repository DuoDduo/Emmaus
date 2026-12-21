-- Recording on every plan; the Free plan keeps library items for 7 days, then the
-- background job deletes them (file first, then the row). Paid plans keep them until a
-- leader deletes them: no `recording_retention_days` key means "kept".
--
-- Churches also say which plan they want when they apply. They start on Free and can
-- upgrade to the plan they chose from Manage > Billing.

update plans
set limits = limits || '{"recording": true, "storage_gb": 5, "recording_retention_days": 7}'::jsonb
where id = 'free';

alter table organizations
  add column requested_plan text references plans (id) on delete set null;

comment on column organizations.requested_plan is
  'The plan chosen when the church applied. The church starts on Free until it upgrades.';
