-- What learners buy is now called "credits" (1 credit = one 60-minute class). A "class" is a lesson on the calendar.

-- credit_ledger (was class_ledger) ------------------------------------------------------------
alter table public.class_ledger rename to credit_ledger;
alter index public.class_ledger_pkey rename to credit_ledger_pkey;
alter index public.class_ledger_student_idx rename to credit_ledger_student_idx;
alter table public.credit_ledger rename constraint class_ledger_change to credit_ledger_change;
alter table public.credit_ledger rename constraint class_ledger_reason to credit_ledger_reason;
alter table public.credit_ledger rename constraint class_ledger_student_id_fkey to credit_ledger_student_id_fkey;
alter table public.credit_ledger rename constraint class_ledger_teacher_id_fkey to credit_ledger_teacher_id_fkey;
alter table public.credit_ledger rename constraint class_ledger_payment_id_fkey to credit_ledger_payment_id_fkey;
alter table public.credit_ledger rename constraint class_ledger_other_student_id_fkey to credit_ledger_other_student_id_fkey;
alter sequence if exists public.class_ledger_id_seq rename to credit_ledger_id_seq;
alter policy "Learners view their students' ledger" on public.credit_ledger rename to "Learners view their students' credit ledger";
alter policy "Teachers view ledger for their classes" on public.credit_ledger rename to "Teachers view the credit ledger for their learners";

-- credit_balances (was class_balances) ----------------------------------------------------------
alter table public.class_balances rename to credit_balances;
alter table public.credit_balances rename column classes_purchased to credits_purchased;
alter table public.credit_balances rename column classes_used to credits_used;
alter index public.class_balances_pkey rename to credit_balances_pkey;
alter index public.class_balances_teacher_id_idx rename to credit_balances_teacher_id_idx;
alter table public.credit_balances rename constraint balances_purchased to credit_balances_purchased;
alter table public.credit_balances rename constraint balances_used to credit_balances_used;
alter table public.credit_balances rename constraint class_balances_student_id_fkey to credit_balances_student_id_fkey;
alter table public.credit_balances rename constraint class_balances_teacher_id_fkey to credit_balances_teacher_id_fkey;
alter trigger class_balances_set_updated_at on public.credit_balances rename to credit_balances_set_updated_at;
alter policy "Learners view their students' balances" on public.credit_balances rename to "Learners view their students' credits";
alter policy "Teachers view balances for their classes" on public.credit_balances rename to "Teachers view credits for their learners";

-- Bundles and payments count credits -----------------------------------------------------------
alter table public.teacher_bundles rename column classes to credits;
alter table public.teacher_bundles rename constraint teacher_bundles_classes to teacher_bundles_credits;
alter table public.payments rename column classes to credits;
alter table public.payments rename constraint payments_classes to payments_credits;

-- A cancelled booking records whether the learner got the credit back.
alter table public.bookings rename column class_returned to credit_returned;

-- Functions, rewritten with the new names --------------------------------------------------------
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
    insert into public.credit_balances (student_id, teacher_id, credits_purchased)
    values (p.student_id, p.teacher_id, p.credits)
    on conflict (student_id, teacher_id)
    do update set credits_purchased = public.credit_balances.credits_purchased + excluded.credits_purchased;
    insert into public.credit_ledger (student_id, teacher_id, change, reason, payment_id)
    values (p.student_id, p.teacher_id, p.credits, 'bought', p.id);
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
  b public.credit_balances;
  n integer := coalesce(array_length(p_starts, 1), 0);
  ids uuid[];
begin
  if n = 0 then
    raise exception 'No times picked' using errcode = 'P0001', hint = 'none';
  end if;
  if not exists (select 1 from public.students where id = p_student_id and learner_id = p_learner_id) then
    raise exception 'Not your student' using errcode = 'P0001', hint = 'student';
  end if;
  select * into b from public.credit_balances where student_id = p_student_id and teacher_id = p_teacher_id for update;
  if not found or b.credits_purchased - b.credits_used < n then
    raise exception 'Not enough credits left' using errcode = 'P0001', hint = 'balance';
  end if;
  update public.credit_balances set credits_used = credits_used + n where student_id = p_student_id and teacher_id = p_teacher_id;

  with ins as (
    insert into public.bookings (teacher_id, student_id, learner_id, starts_at, ends_at)
    select p_teacher_id, p_student_id, p_learner_id, s, s + interval '60 minutes' from unnest(p_starts) as s
    returning id, starts_at
  )
  select array_agg(id order by starts_at) into ids from ins;

  insert into public.credit_ledger (student_id, teacher_id, change, reason, booking_ids)
  values (p_student_id, p_teacher_id, -n, 'booked', ids);

  return query select * from public.bookings where id = any (ids) order by starts_at;
end;
$$;

create or replace function public.cancel_booking(p_booking_id uuid, p_by text, p_return boolean, p_message text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  update public.bookings
     set status = 'cancelled', cancelled_by = p_by, cancelled_at = now(), credit_returned = p_return,
         cancel_message = nullif(left(trim(coalesce(p_message, '')), 500), '')
   where id = p_booking_id and status = 'booked'
   returning * into bk;
  if not found then
    raise exception 'Not booked' using errcode = 'P0001', hint = 'not_booked';
  end if;
  if p_return then
    update public.credit_balances set credits_used = greatest(credits_used - 1, 0)
     where student_id = bk.student_id and teacher_id = bk.teacher_id;
    insert into public.credit_ledger (student_id, teacher_id, change, reason, booking_ids)
    values (bk.student_id, bk.teacher_id, 1, case when p_by = 'teacher' then 'teacher_cancelled' else 'cancelled_returned' end, array[bk.id]);
  end if;
  return bk;
end;
$$;

drop function public.move_classes(uuid, uuid, uuid, uuid, integer);
create function public.move_credits(p_learner_id uuid, p_from_student uuid, p_to_student uuid, p_teacher_id uuid, p_count integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.credit_balances;
begin
  if p_count is null or p_count < 1 or p_from_student = p_to_student then
    raise exception 'Nothing to move' using errcode = 'P0001', hint = 'none';
  end if;
  if (select count(*) from public.students where id in (p_from_student, p_to_student) and learner_id = p_learner_id) <> 2 then
    raise exception 'Not your students' using errcode = 'P0001', hint = 'student';
  end if;
  select * into b from public.credit_balances where student_id = p_from_student and teacher_id = p_teacher_id for update;
  if not found or b.credits_purchased - b.credits_used < p_count then
    raise exception 'Not enough unused credits' using errcode = 'P0001', hint = 'balance';
  end if;
  update public.credit_balances set credits_purchased = credits_purchased - p_count
   where student_id = p_from_student and teacher_id = p_teacher_id;
  insert into public.credit_balances (student_id, teacher_id, credits_purchased)
  values (p_to_student, p_teacher_id, p_count)
  on conflict (student_id, teacher_id)
  do update set credits_purchased = public.credit_balances.credits_purchased + excluded.credits_purchased;
  insert into public.credit_ledger (student_id, teacher_id, change, reason, other_student_id)
  values (p_from_student, p_teacher_id, -p_count, 'moved_to_sibling', p_to_student),
         (p_to_student, p_teacher_id, p_count, 'moved_from_sibling', p_from_student);
end;
$$;

revoke execute on function public.move_credits(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.move_credits(uuid, uuid, uuid, uuid, integer) to service_role;
