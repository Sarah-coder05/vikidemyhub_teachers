-- When the payer ticked "I understand this payment is non-refundable and agree to the class rules".
alter table public.payments add column refund_terms_accepted_at timestamptz;

-- Move unused classes from one of a learner's students to another, with the same teacher.
-- Only classes not yet booked or used can move. Server only.
create or replace function public.move_classes(
  p_learner_id uuid,
  p_from_student uuid,
  p_to_student uuid,
  p_teacher_id uuid,
  p_count integer
)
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

  select * into b from public.class_balances
   where student_id = p_from_student and teacher_id = p_teacher_id
   for update;
  if not found or b.classes_purchased - b.classes_used < p_count then
    raise exception 'Not enough unused classes' using errcode = 'P0001', hint = 'balance';
  end if;

  update public.class_balances set classes_purchased = classes_purchased - p_count
   where student_id = p_from_student and teacher_id = p_teacher_id;

  insert into public.class_balances (student_id, teacher_id, classes_purchased)
  values (p_to_student, p_teacher_id, p_count)
  on conflict (student_id, teacher_id)
  do update set classes_purchased = public.class_balances.classes_purchased + excluded.classes_purchased;
end;
$$;
revoke execute on function public.move_classes(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.move_classes(uuid, uuid, uuid, uuid, integer) to service_role;
