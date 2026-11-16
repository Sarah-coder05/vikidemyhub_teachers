-- Booked classes. Each booking uses one class from the student's bundle with that teacher
-- (class_balances.classes_used). Cancelling in time gives the class back.
-- Only the server writes here (after checking the teacher's availability and the class rules).
create extension if not exists btree_gist with schema extensions;

alter table public.learners add column timezone text
  constraint learners_timezone_length check (char_length(timezone) <= 64);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  learner_id uuid not null references public.learners (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'booked' constraint bookings_status check (status in ('booked', 'cancelled')),
  cancelled_by text constraint bookings_cancelled_by check (cancelled_by in ('learner', 'teacher')),
  cancelled_at timestamptz,
  class_returned boolean not null default false,
  rescheduled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_sixty_minutes check (ends_at = starts_at + interval '60 minutes'),
  -- A teacher can't have two classes at the same time.
  constraint bookings_no_overlap exclude using gist (
    teacher_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'booked')
);

create index bookings_teacher_starts_idx on public.bookings (teacher_id, starts_at);
create index bookings_student_starts_idx on public.bookings (student_id, starts_at);
create index bookings_learner_starts_idx on public.bookings (learner_id, starts_at);

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

alter table public.bookings enable row level security;

create policy "Learners view their own bookings"
  on public.bookings for select to authenticated
  using ((select auth.uid()) = learner_id);

create policy "Teachers view their own bookings"
  on public.bookings for select to authenticated
  using ((select auth.uid()) = teacher_id);

revoke all on table public.bookings from anon, authenticated;
grant select on table public.bookings to authenticated;

-- Book several classes at once: all or nothing.
create or replace function public.book_classes(
  p_learner_id uuid,
  p_student_id uuid,
  p_teacher_id uuid,
  p_starts timestamptz[]
)
returns setof public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.class_balances;
  n integer := coalesce(array_length(p_starts, 1), 0);
begin
  if n = 0 then
    raise exception 'No times picked' using errcode = 'P0001', hint = 'none';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and learner_id = p_learner_id) then
    raise exception 'Not your student' using errcode = 'P0001', hint = 'student';
  end if;

  select * into b from public.class_balances
   where student_id = p_student_id and teacher_id = p_teacher_id
   for update;
  if not found or b.classes_purchased - b.classes_used < n then
    raise exception 'Not enough classes left' using errcode = 'P0001', hint = 'balance';
  end if;

  update public.class_balances set classes_used = classes_used + n
   where student_id = p_student_id and teacher_id = p_teacher_id;

  return query
    insert into public.bookings (teacher_id, student_id, learner_id, starts_at, ends_at)
    select p_teacher_id, p_student_id, p_learner_id, s, s + interval '60 minutes'
      from unnest(p_starts) as s
    returning *;
end;
$$;

-- Cancel one class. p_return gives the class back to the bundle.
create or replace function public.cancel_booking(p_booking_id uuid, p_by text, p_return boolean)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  update public.bookings
     set status = 'cancelled', cancelled_by = p_by, cancelled_at = now(), class_returned = p_return
   where id = p_booking_id and status = 'booked'
   returning * into bk;
  if not found then
    raise exception 'Not booked' using errcode = 'P0001', hint = 'not_booked';
  end if;
  if p_return then
    update public.class_balances set classes_used = greatest(classes_used - 1, 0)
     where student_id = bk.student_id and teacher_id = bk.teacher_id;
  end if;
  return bk;
end;
$$;

-- Move one class to a new time (the overlap rule still applies).
create or replace function public.reschedule_booking(p_booking_id uuid, p_starts_at timestamptz)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  update public.bookings
     set starts_at = p_starts_at, ends_at = p_starts_at + interval '60 minutes', rescheduled_at = now()
   where id = p_booking_id and status = 'booked'
   returning * into bk;
  if not found then
    raise exception 'Not booked' using errcode = 'P0001', hint = 'not_booked';
  end if;
  return bk;
end;
$$;

revoke execute on function public.book_classes(uuid, uuid, uuid, timestamptz[]) from public, anon, authenticated;
revoke execute on function public.cancel_booking(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.reschedule_booking(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.book_classes(uuid, uuid, uuid, timestamptz[]) to service_role;
grant execute on function public.cancel_booking(uuid, text, boolean) to service_role;
grant execute on function public.reschedule_booking(uuid, timestamptz) to service_role;
