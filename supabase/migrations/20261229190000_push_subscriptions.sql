-- Browser notifications (web push): one row per browser that said yes. Written only by the server
-- (after checking who is signed in); people can read their own rows.
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "People read their own browser notifications"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update, delete, truncate on public.push_subscriptions from authenticated;
revoke all on public.push_subscriptions from anon;
