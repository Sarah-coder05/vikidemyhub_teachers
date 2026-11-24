-- The live classroom: who joined and left when (a record for missed or short classes), and the learner's rating.

create table public.class_attendance (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null constraint attendance_role check (role in ('teacher', 'learner')),
  event text not null constraint attendance_event check (event in ('joined', 'left')),
  at timestamptz not null default now()
);

comment on table public.class_attendance is
  'Join and leave times for each class room. Written by the server only; the teacher and learner on the booking can read them.';

create index class_attendance_booking_idx on public.class_attendance (booking_id, at);

alter table public.class_attendance enable row level security;

create policy "People on the booking read its attendance"
  on public.class_attendance for select
  to authenticated
  using (exists (
    select 1 from public.bookings b
     where b.id = booking_id and ((select auth.uid()) = b.teacher_id or (select auth.uid()) = b.learner_id)
  ));

revoke all on table public.class_attendance from anon, authenticated;
grant select on table public.class_attendance to authenticated;

create table public.class_feedback (
  booking_id uuid primary key references public.bookings (id) on delete cascade,
  learner_id uuid not null references public.learners (id) on delete cascade,
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  rating smallint not null constraint feedback_rating check (rating between 1 and 5),
  tags text[] not null default '{}' constraint feedback_tags check (cardinality(tags) <= 6),
  created_at timestamptz not null default now()
);

comment on table public.class_feedback is 'The learner''s rating after a class. Only the teacher (and the learner who sent it) can read it.';

create index class_feedback_teacher_idx on public.class_feedback (teacher_id, created_at desc);

alter table public.class_feedback enable row level security;

create policy "Learners read their own feedback"
  on public.class_feedback for select
  to authenticated
  using ((select auth.uid()) = learner_id);

create policy "Teachers read feedback on their classes"
  on public.class_feedback for select
  to authenticated
  using ((select auth.uid()) = teacher_id);

revoke all on table public.class_feedback from anon, authenticated;
grant select on table public.class_feedback to authenticated;
