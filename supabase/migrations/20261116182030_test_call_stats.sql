-- Call-quality samples from the /dev/test-room page (one row every 10 seconds per person in a call).
create table public.test_call_stats (
  id bigint generated always as identity primary key,
  room text not null constraint test_call_stats_room check (char_length(room) between 1 and 60),
  user_id uuid not null references auth.users (id) on delete cascade,
  network text constraint test_call_stats_network check (char_length(network) <= 60),
  quality text not null constraint test_call_stats_quality check (quality in ('normal', 'saver', 'audio')),
  rtt_ms integer,
  loss_pct numeric(5, 2),
  kbps_in integer,
  kbps_out integer,
  mb_total numeric(10, 2),
  created_at timestamptz not null default now()
);
create index test_call_stats_room_idx on public.test_call_stats (room, created_at);

alter table public.test_call_stats enable row level security;

create policy "Signed-in users add their own call stats"
  on public.test_call_stats for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Signed-in users read their own call stats"
  on public.test_call_stats for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.test_call_stats from anon, authenticated;
grant select, insert on table public.test_call_stats to authenticated;
