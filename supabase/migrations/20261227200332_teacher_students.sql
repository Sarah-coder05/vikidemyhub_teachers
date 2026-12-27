-- The teacher's Students page.
-- A student is a learner (an adult learner, or a child on a parent's account) with at least one
-- successful payment to this teacher. Someone who only sent a class request is not a student.

create index if not exists payments_student_teacher_paid_idx
  on public.payments (student_id, teacher_id) where status = 'success';

-- 1. Teachers read the students who have paid them (names, grades, subject), and nobody else's.
create policy "Teachers read students who have paid them"
  on public.students for select to authenticated
  using (
    exists (
      select 1 from public.payments p
      where p.student_id = students.id
        and p.teacher_id = (select auth.uid())
        and p.status = 'success'
    )
  );

-- 2. The parent (or adult learner) who pays: name, email, phone and time zone only.
-- A function rather than a policy on learners, so teachers never see the rest of the account
-- (consents, email settings). Only accounts that have paid the calling teacher are returned.
create or replace function public.teacher_student_payers()
returns table (id uuid, full_name text, email text, phone text, timezone text)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.full_name, l.email, l.phone, l.timezone
  from public.learners l
  where exists (
    select 1 from public.payments p
    where p.learner_id = l.id
      and p.teacher_id = (select auth.uid())
      and p.status = 'success'
  );
$$;

revoke execute on function public.teacher_student_payers() from public, anon;
grant execute on function public.teacher_student_payers() to authenticated;

comment on function public.teacher_student_payers() is
  'Contact details of the accounts that have paid the calling teacher (Students page).';

-- 3. A teacher's private notes on a student. Never shown to learners or parents, and not readable
-- with a connected app's token (Claude, ChatGPT): those tokens carry a client_id claim.
create table public.teacher_student_notes (
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  body text not null default '' constraint teacher_student_notes_body check (char_length(body) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (teacher_id, student_id)
);

comment on table public.teacher_student_notes is
  'Private notes a teacher keeps on one of their students. Only that teacher can read or write them, and not through a connected app.';

create trigger teacher_student_notes_set_updated_at
  before update on public.teacher_student_notes
  for each row execute function public.set_updated_at();

alter table public.teacher_student_notes enable row level security;

create policy "Teachers read their own notes"
  on public.teacher_student_notes for select to authenticated
  using (teacher_id = (select auth.uid()) and (select auth.jwt() ->> 'client_id') is null);

create policy "Teachers write notes on students who have paid them"
  on public.teacher_student_notes for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and (select auth.jwt() ->> 'client_id') is null
    and exists (
      select 1 from public.payments p
      where p.student_id = teacher_student_notes.student_id
        and p.teacher_id = (select auth.uid())
        and p.status = 'success'
    )
  );

create policy "Teachers update their own notes"
  on public.teacher_student_notes for update to authenticated
  using (teacher_id = (select auth.uid()) and (select auth.jwt() ->> 'client_id') is null)
  with check (teacher_id = (select auth.uid()));

revoke all on public.teacher_student_notes from anon;
revoke all on public.teacher_student_notes from authenticated;
grant select, insert on public.teacher_student_notes to authenticated;
grant update (body) on public.teacher_student_notes to authenticated;
