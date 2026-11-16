-- When learners can book a teacher: weekly hours (in the teacher's own time zone), booking rules and days off.
-- One row per teacher. Weekly hours are stored as minutes from midnight:
--   {"1": [[960, 1200]], "6": [[600, 840]]}   (1 = Monday … 7 = Sunday; a missing day = not available)
-- Days off: [{"from": "2026-12-25", "to": "2026-12-26"}, …]
create table public.teacher_availability (
  teacher_id uuid primary key references public.teachers (id) on delete cascade,
  weekly jsonb not null default '{}'::jsonb constraint availability_weekly_object check (jsonb_typeof(weekly) = 'object'),
  min_notice_hours smallint not null default 12 constraint availability_notice check (min_notice_hours in (2, 6, 12, 24)),
  book_ahead_weeks smallint not null default 4 constraint availability_ahead check (book_ahead_weeks in (2, 4, 8)),
  break_minutes smallint not null default 0 constraint availability_break check (break_minutes in (0, 15, 30)),
  days_off jsonb not null default '[]'::jsonb constraint availability_days_off_array check (
    jsonb_typeof(days_off) = 'array' and jsonb_array_length(days_off) <= 60
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger teacher_availability_set_updated_at
  before update on public.teacher_availability
  for each row execute function public.set_updated_at();

alter table public.teacher_availability enable row level security;

create policy "Teachers view their own availability"
  on public.teacher_availability for select to authenticated
  using ((select auth.uid()) = teacher_id);

create policy "Teachers add their own availability"
  on public.teacher_availability for insert to authenticated
  with check ((select auth.uid()) = teacher_id);

create policy "Teachers update their own availability"
  on public.teacher_availability for update to authenticated
  using ((select auth.uid()) = teacher_id) with check ((select auth.uid()) = teacher_id);

revoke all on table public.teacher_availability from anon, authenticated;
grant select on table public.teacher_availability to authenticated;
grant insert (teacher_id, weekly, min_notice_hours, book_ahead_weeks, break_minutes, days_off)
  on table public.teacher_availability to authenticated;
grant update (weekly, min_notice_hours, book_ahead_weeks, break_minutes, days_off)
  on table public.teacher_availability to authenticated;
