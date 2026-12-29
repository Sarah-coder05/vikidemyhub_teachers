-- A teacher's students are everyone with class credits with them: bought, or moved over from a
-- brother or sister (credit_balances has a row either way). Until now only students who had paid
-- the teacher themselves counted, so a child whose credits came from a sibling was missing from
-- the teacher's Students page and couldn't be messaged or set work.

create or replace function public.is_teachers_student(p_teacher uuid, p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.credit_balances b where b.teacher_id = p_teacher and b.student_id = p_student
  ) or exists (
    select 1 from public.payments p where p.teacher_id = p_teacher and p.student_id = p_student and p.status = 'success'
  );
$$;
-- Only the server (and the functions below) may ask about any pair.
revoke execute on function public.is_teachers_student(uuid, uuid) from public, anon, authenticated;

-- For access rules: is this student one of the signed-in teacher's? Answers only about yourself.
create or replace function public.is_my_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_teachers_student((select auth.uid()), p_student);
$$;
revoke execute on function public.is_my_student(uuid) from public, anon;
grant execute on function public.is_my_student(uuid) to authenticated;

drop policy if exists "Teachers read students who have paid them" on public.students;
create policy "Teachers read their students" on public.students
  for select to authenticated
  using (public.is_my_student(id));

create or replace function public.ensure_conversation(p_teacher uuid, p_student uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
begin
  select id into conv from public.conversations where teacher_id = p_teacher and student_id = p_student;
  if conv is not null then return conv; end if;
  if not public.is_teachers_student(p_teacher, p_student) then
    return null;
  end if;
  insert into public.conversations (teacher_id, student_id, teacher_name, student_name)
  select p_teacher, p_student, coalesce(t.full_name, ''), trim(s.first_name || ' ' || coalesce(s.last_name, ''))
  from public.teachers t, public.students s
  where t.id = p_teacher and s.id = p_student
  on conflict (teacher_id, student_id) do nothing
  returning id into conv;
  if conv is null then
    select id into conv from public.conversations where teacher_id = p_teacher and student_id = p_student;
  end if;
  return conv;
end;
$$;
