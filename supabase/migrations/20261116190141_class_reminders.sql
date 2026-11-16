-- Class reminder emails, about 1 hour before each class.
-- Supabase's own scheduler (pg_cron) calls /api/cron/reminders every 10 minutes through pg_net.
-- The shared secret is generated here, kept in Vault, and never leaves the database except in that request.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

alter table public.bookings add column reminder_sent_at timestamptz;
create index bookings_reminder_due_idx on public.bookings (starts_at) where status = 'booked' and reminder_sent_at is null;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'reminders_cron_secret', 'Bearer token for /api/cron/reminders');

-- The server checks a request's token against the Vault secret (service role only).
create or replace function public.check_reminders_secret(p_token text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
     where name = 'reminders_cron_secret' and decrypted_secret = p_token
  );
$$;
revoke execute on function public.check_reminders_secret(text) from public, anon, authenticated;
grant execute on function public.check_reminders_secret(text) to service_role;
