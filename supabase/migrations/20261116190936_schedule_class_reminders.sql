-- Every 10 minutes, ask the app to send reminders for classes starting within the hour.
select cron.schedule(
  'class-reminders',
  '*/10 * * * *',
  $job$
  select net.http_post(
    url := 'https://teachers.vikidemyhub.com/api/cron/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $job$
);
