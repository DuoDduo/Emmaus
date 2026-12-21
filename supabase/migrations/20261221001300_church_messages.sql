-- Each church's own wording for the emails and notices Emmaus sends on its behalf:
-- sender name, reply-to address, greeting, sign-off, and the reminder and
-- cancellation texts. Empty means "use the Emmaus default". Read and written only
-- through the API (service role), like the rest of a church's settings.

alter table organizations
  add column message_settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(message_settings) = 'object' and pg_column_size(message_settings) < 16000);

-- The outbox remembers who an email is from and where replies go, so a church's
-- emails read "Grace Church" and replies reach the church office.
alter table email_outbox
  add column from_name text check (char_length(from_name) <= 70),
  add column reply_to  text check (char_length(reply_to) <= 254);
