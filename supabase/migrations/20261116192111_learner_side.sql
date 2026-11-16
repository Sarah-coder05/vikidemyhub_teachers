-- Learner side: children's details, account preferences, cancel messages, reminder markers,
-- and a class ledger (every class added or used, so the numbers always add up).

-- Children / learners on an account ------------------------------------------------------------
alter table public.students
  add column last_name text constraint students_last_name check (char_length(last_name) <= 40),
  add column age smallint constraint students_age check (age between 3 and 120),
  add column subject text constraint students_subject check (char_length(subject) <= 60),
  add column guardian_consent_at timestamptz;

-- Account holder preferences ---------------------------------------------------------------------
alter table public.learners
  add column phone text constraint learners_phone check (char_length(phone) <= 30),
  add column email_day_before boolean not null default true,
  add column email_hour_before boolean not null default true,
  add column email_summaries boolean not null default true,
  add column email_running_low boolean not null default true,
  add column save_data_default boolean not null default false;

revoke update on table public.learners from authenticated;
grant update (full_name, phone, timezone, email_day_before, email_hour_before, email_summaries, email_running_low,
  save_data_default, marketing_opt_in, marketing_opt_in_at) on table public.learners to authenticated;

-- Bookings: an optional message with a cancellation, and the day-before reminder marker ------------
alter table public.bookings
  add column cancel_message text constraint bookings_cancel_message check (char_length(cancel_message) <= 500),
  add column day_before_sent_at timestamptz;

-- Running-low email: sent once per bundle (remember the purchased total it was sent for) ----------
alter table public.class_balances add column low_warned_at_purchased integer;

-- Class ledger -------------------------------------------------------------------------------------
create table public.class_ledger (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.students (id) on delete cascade,
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  change integer not null constraint class_ledger_change check (change <> 0),
  reason text not null constraint class_ledger_reason check (
    reason in ('bought', 'booked', 'cancelled_returned', 'teacher_cancelled', 'moved_to_sibling', 'moved_from_sibling')
  ),
  payment_id uuid references public.payments (id) on delete set null,
  booking_ids uuid[] not null default '{}',
  other_student_id uuid references public.students (id) on delete set null,
  created_at timestamptz not null default now()
);
create index class_ledger_student_idx on public.class_ledger (student_id, teacher_id, created_at);

alter table public.class_ledger enable row level security;
create policy "Learners view their students' ledger"
  on public.class_ledger for select to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.learner_id = (select auth.uid())));
create policy "Teachers view ledger for their classes"
  on public.class_ledger for select to authenticated
  using ((select auth.uid()) = teacher_id);
revoke all on table public.class_ledger from anon, authenticated;
grant select on table public.class_ledger to authenticated;

-- Backfill from what already happened -------------------------------------------------------------
insert into public.class_ledger (student_id, teacher_id, change, reason, payment_id, created_at)
select student_id, teacher_id, classes, 'bought', id, paid_at
  from public.payments where status = 'success' and student_id is not null and teacher_id is not null and paid_at is not null;

insert into public.class_ledger (student_id, teacher_id, change, reason, booking_ids, created_at)
select student_id, teacher_id, -count(*)::int, 'booked', array_agg(id order by starts_at), min(created_at)
  from public.bookings group by student_id, teacher_id, date_trunc('second', created_at);

insert into public.class_ledger (student_id, teacher_id, change, reason, booking_ids, created_at)
select student_id, teacher_id, 1, case when cancelled_by = 'teacher' then 'teacher_cancelled' else 'cancelled_returned' end, array[id], cancelled_at
  from public.bookings where status = 'cancelled' and class_returned and cancelled_at is not null;

-- Keep the ledger in step with every change to a balance --------------------------------------------
create or replace function public.confirm_payment(
  p_reference text, p_transaction_id bigint, p_channel text, p_paid_at timestamptz, p_paystack_fee_kobo integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
begin
  update public.payments
     set status = 'success', paystack_transaction_id = p_transaction_id, channel = p_channel,
         paid_at = coalesce(p_paid_at, now()), paystack_fee_kobo = coalesce(p_paystack_fee_kobo, paystack_fee_kobo),
         last_checked_at = now()
   where reference = p_reference and status <> 'success'
   returning * into p;
  if not found then
    return false;
  end if;
  if p.student_id is not null and p.teacher_id is not null then
    insert into public.class_balances (student_id, teacher_id, classes_purchased)
    values (p.student_id, p.teacher_id, p.classes)
    on conflict (student_id, teacher_id)
    do update set classes_purchased = public.class_balances.classes_purchased + excluded.classes_purchased;
    insert into public.class_ledger (student_id, teacher_id, change, reason, payment_id)
    values (p.student_id, p.teacher_id, p.classes, 'bought', p.id);
  end if;
  return true;
end;
$$;

create or replace function public.book_classes(p_learner_id uuid, p_student_id uuid, p_teacher_id uuid, p_starts timestamptz[])
returns setof public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.class_balances;
  n integer := coalesce(array_length(p_starts, 1), 0);
  ids uuid[];
begin
  if n = 0 then
    raise exception 'No times picked' using errcode = 'P0001', hint = 'none';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and learner_id = p_learner_id) then
    raise exception 'Not your student' using errcode = 'P0001', hint = 'student';
  end if;
  select * into b from public.class_balances where student_id = p_student_id and teacher_id = p_teacher_id for update;
  if not found or b.classes_purchased - b.classes_used < n then
    raise exception 'Not enough classes left' using errcode = 'P0001', hint = 'balance';
  end if;
  update public.class_balances set classes_used = classes_used + n where student_id = p_student_id and teacher_id = p_teacher_id;

  with ins as (
    insert into public.bookings (teacher_id, student_id, learner_id, starts_at, ends_at)
    select p_teacher_id, p_student_id, p_learner_id, s, s + interval '60 minutes' from unnest(p_starts) as s
    returning id, starts_at
  )
  select array_agg(id order by starts_at) into ids from ins;

  insert into public.class_ledger (student_id, teacher_id, change, reason, booking_ids)
  values (p_student_id, p_teacher_id, -n, 'booked', ids);

  return query select * from public.bookings where id = any (ids) order by starts_at;
end;
$$;

drop function public.cancel_booking(uuid, text, boolean);
create function public.cancel_booking(p_booking_id uuid, p_by text, p_return boolean, p_message text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  update public.bookings
     set status = 'cancelled', cancelled_by = p_by, cancelled_at = now(), class_returned = p_return,
         cancel_message = nullif(left(trim(coalesce(p_message, '')), 500), '')
   where id = p_booking_id and status = 'booked'
   returning * into bk;
  if not found then
    raise exception 'Not booked' using errcode = 'P0001', hint = 'not_booked';
  end if;
  if p_return then
    update public.class_balances set classes_used = greatest(classes_used - 1, 0)
     where student_id = bk.student_id and teacher_id = bk.teacher_id;
    insert into public.class_ledger (student_id, teacher_id, change, reason, booking_ids)
    values (bk.student_id, bk.teacher_id, 1, case when p_by = 'teacher' then 'teacher_cancelled' else 'cancelled_returned' end, array[bk.id]);
  end if;
  return bk;
end;
$$;

create or replace function public.move_classes(p_learner_id uuid, p_from_student uuid, p_to_student uuid, p_teacher_id uuid, p_count integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.class_balances;
begin
  if p_count is null or p_count < 1 or p_from_student = p_to_student then
    raise exception 'Nothing to move' using errcode = 'P0001', hint = 'none';
  end if;
  if (select count(*) from public.students where id in (p_from_student, p_to_student) and learner_id = p_learner_id) <> 2 then
    raise exception 'Not your students' using errcode = 'P0001', hint = 'student';
  end if;
  select * into b from public.class_balances where student_id = p_from_student and teacher_id = p_teacher_id for update;
  if not found or b.classes_purchased - b.classes_used < p_count then
    raise exception 'Not enough unused classes' using errcode = 'P0001', hint = 'balance';
  end if;
  update public.class_balances set classes_purchased = classes_purchased - p_count
   where student_id = p_from_student and teacher_id = p_teacher_id;
  insert into public.class_balances (student_id, teacher_id, classes_purchased)
  values (p_to_student, p_teacher_id, p_count)
  on conflict (student_id, teacher_id)
  do update set classes_purchased = public.class_balances.classes_purchased + excluded.classes_purchased;
  insert into public.class_ledger (student_id, teacher_id, change, reason, other_student_id)
  values (p_from_student, p_teacher_id, -p_count, 'moved_to_sibling', p_to_student),
         (p_to_student, p_teacher_id, p_count, 'moved_from_sibling', p_from_student);
end;
$$;

revoke execute on function public.confirm_payment(text, bigint, text, timestamptz, integer) from public, anon, authenticated;
revoke execute on function public.book_classes(uuid, uuid, uuid, timestamptz[]) from public, anon, authenticated;
revoke execute on function public.cancel_booking(uuid, text, boolean, text) from public, anon, authenticated;
revoke execute on function public.move_classes(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.confirm_payment(text, bigint, text, timestamptz, integer) to service_role;
grant execute on function public.book_classes(uuid, uuid, uuid, timestamptz[]) to service_role;
grant execute on function public.cancel_booking(uuid, text, boolean, text) to service_role;
grant execute on function public.move_classes(uuid, uuid, uuid, uuid, integer) to service_role;
