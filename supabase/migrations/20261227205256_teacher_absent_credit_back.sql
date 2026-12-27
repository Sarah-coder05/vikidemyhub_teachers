-- When the learner joins a class but the teacher never does, the learner gets the class credit back
-- (the Terms: "Teacher cancels or doesn't turn up: the learner gets the class credit back to rebook").
-- When the teacher joins and the learner doesn't, the class counts as done (nothing changes here).
-- The class reminders job (every 10 minutes) calls this after the room has closed and emails both sides.

alter table public.credit_ledger drop constraint credit_ledger_reason;
alter table public.credit_ledger add constraint credit_ledger_reason check (
  reason in ('bought', 'booked', 'cancelled_returned', 'teacher_cancelled', 'teacher_absent', 'moved_to_sibling', 'moved_from_sibling', 'admin_added', 'admin_removed')
);

comment on column public.bookings.credit_returned is
  'The class credit went back to the learner: a cancellation that returned it, or a class the teacher never joined (still status booked).';

-- Returns the bookings it handled, each once: the booking keeps status 'booked' and gets
-- credit_returned = true, so running it again does nothing. Looks back 7 days at most.
create or replace function public.return_credits_for_teacher_absences()
returns setof public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  bk public.bookings;
begin
  for bk in
    select b.* from public.bookings b
    where b.status = 'booked'
      and not b.credit_returned
      -- The room closes 15 minutes after the end (src/lib/classroom-rules.ts).
      and b.ends_at <= now() - interval '15 minutes'
      and b.ends_at > now() - interval '7 days'
      and exists (select 1 from public.class_attendance a where a.booking_id = b.id and a.role = 'learner' and a.event = 'joined')
      and not exists (select 1 from public.class_attendance a where a.booking_id = b.id and a.role = 'teacher' and a.event = 'joined')
    for update of b skip locked
  loop
    update public.bookings set credit_returned = true where id = bk.id returning * into bk;
    update public.credit_balances set credits_used = greatest(credits_used - 1, 0)
     where student_id = bk.student_id and teacher_id = bk.teacher_id;
    insert into public.credit_ledger (student_id, teacher_id, change, reason, booking_ids)
    values (bk.student_id, bk.teacher_id, 1, 'teacher_absent', array[bk.id]);
    return next bk;
  end loop;
end;
$$;

revoke execute on function public.return_credits_for_teacher_absences() from public, anon, authenticated;

comment on function public.return_credits_for_teacher_absences() is
  'Server only: gives the class credit back for ended classes the learner joined and the teacher did not.';
