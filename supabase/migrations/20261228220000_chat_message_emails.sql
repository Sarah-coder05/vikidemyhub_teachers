-- "New message" emails every 5 minutes (see src/app/api/cron/messages). Apply after the app with that
-- route is live. Uses the reminders secret in Vault.
select cron.schedule(
  'chat-message-emails',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := 'https://teachers.vikidemyhub.com/api/cron/messages',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $job$
);
