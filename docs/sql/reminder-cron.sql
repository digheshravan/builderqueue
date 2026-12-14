-- Hosted only. Run in the Supabase dashboard (SQL editor) of the hosted project, never as a
-- migration: self-hosters run the worker instead, and this needs the hosted site's secret.
-- See docs/HOSTED_TELEGRAM.md for the full order of steps.

-- 1. Extensions (both are available on every Supabase plan).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Store the reminder secret in Vault. Do NOT run this line from this file: the SQL editor
--    saves queries, so a pasted secret would stay in your saved snippets. Instead open a new
--    query, type this one statement with the REMINDER_CRON_SECRET value from Vercel in place of
--    PASTE_SECRET_HERE, run it, then delete that query. Then run the rest of this file.
--    (Running it unedited stores the placeholder; a second create then fails on the same name.)
--    To change it later: select vault.update_secret(id, 'NEW_VALUE') from vault.secrets
--    where name = 'reminder_cron_secret';
-- select vault.create_secret('PASTE_SECRET_HERE', 'reminder_cron_secret');

-- 3. Every minute, ask the website to send the reminders that are due. The secret is read from
--    Vault on each run, so it never appears in the job's text. The 55 s timeout keeps the call
--    open for the route's 45 s work budget.
select cron.schedule(
  'builderqueue-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://builderqueue.vercel.app/api/reminders/tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'reminder_cron_secret'
      )
    ),
    timeout_milliseconds := 55000
  );
  $$
);

-- 4. pg_cron never trims its run history; keep three days of it.
select cron.schedule(
  'builderqueue-cron-cleanup',
  '17 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '3 days' $$
);

-- Check it's working (status should be 'succeeded', and responses 200):
--   select status, start_time from cron.job_run_details order by start_time desc limit 5;
--   select status_code, created from net._http_response order by created desc limit 5;
-- Stop it:
--   select cron.unschedule('builderqueue-reminders');
