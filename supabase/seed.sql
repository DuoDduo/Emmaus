-- =============================================================================
-- Local development data. Runs after migrations on `pnpm db:reset`.
-- Never run against production.
--
-- Creates one leader account (leader@emmaus.test) so sessions have a host.
-- Sign in locally with a magic link; the email appears in Inbucket at
-- http://localhost:54324.
-- =============================================================================

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at,
                        raw_user_meta_data, created_at, updated_at)
values (
  '00000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'leader@emmaus.test', now(),
  '{"full_name": "Study Leader"}', now(), now()
);

-- The sign-up trigger created the profile; promote it to leader.
update profiles set role = 'leader'
where id = '00000000-0000-0000-0000-000000000001';

insert into groups (id, name, description, leader_id)
values (
  '10000000-0000-0000-0000-000000000001',
  'Tuesday Evening Study',
  'Walking through the Gospel of Luke, one chapter a week.',
  '00000000-0000-0000-0000-000000000001'
);

insert into sessions (group_id, host_id, title, kind, starts_at, ends_at, passage)
values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
   'The Road to Emmaus', 'study',
   now() + interval '1 day', now() + interval '1 day 1 hour', 'Luke 24:13-35'),
  (null, '00000000-0000-0000-0000-000000000001',
   'Sunday Service', 'livestream',
   now() + interval '4 days', now() + interval '4 days 2 hours', null),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001',
   'Midweek Prayer', 'voice',
   now() + interval '2 days', now() + interval '2 days 45 minutes', 'Psalm 23');
