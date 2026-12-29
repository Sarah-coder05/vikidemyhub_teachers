-- Assignments (see README "Claude Code prompt: assignments").
-- A teacher sets work for one or more of their students; each student gets their own copy (a recipient row)
-- and hands in separately. The paying parent reads everything but can't hand in. Scores and comments can be
-- corrected but never removed. Everything is written by the server after checking who is asking.

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  instructions text not null check (char_length(instructions) between 1 and 3000),
  worksheet_path text,
  worksheet_name text check (char_length(worksheet_name) <= 200),
  worksheet_type text check (worksheet_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  due_at timestamptz not null,
  score_out_of integer check (score_out_of between 1 and 1000),
  allow_files boolean not null default true,
  allow_text boolean not null default false,
  created_at timestamptz not null default now(),
  check (allow_files or allow_text)
);
create index assignments_teacher_idx on public.assignments (teacher_id, created_at desc);

create table public.assignment_recipients (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  status text not null default 'set' check (status in ('set', 'handed_in', 'marked')),
  handed_in_at timestamptz,
  late boolean not null default false,
  text_answer text check (char_length(text_answer) <= 10000),
  note text check (char_length(note) <= 1000),
  score numeric(7, 1),
  comment text check (char_length(comment) <= 3000),
  marked_at timestamptz,
  score_updated_at timestamptz,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (assignment_id, student_id),
  check (score is null or score >= 0)
);
create index assignment_recipients_student_idx on public.assignment_recipients (student_id);
create index assignment_recipients_status_idx on public.assignment_recipients (status);

create table public.assignment_files (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.assignment_recipients (id) on delete cascade,
  path text not null,
  name text not null check (char_length(name) <= 200),
  type text not null check (type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  size integer not null check (size between 1 and 10485760),
  uploaded_at timestamptz not null default now()
);
create index assignment_files_recipient_idx on public.assignment_files (recipient_id);

-- Files can only be added or removed while the work isn't marked.
create or replace function public.assignment_files_unlocked()
returns trigger
language plpgsql
set search_path = ''
as $$
declare st text;
begin
  select status into st from public.assignment_recipients where id = coalesce(new.recipient_id, old.recipient_id);
  if st = 'marked' and tg_op <> 'DELETE' then
    raise exception 'This work has been marked, so files can''t be changed' using errcode = '42501';
  end if;
  if st = 'marked' and tg_op = 'DELETE' and current_setting('vikidemy.cascade', true) is distinct from 'on' then
    raise exception 'This work has been marked, so files can''t be changed' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger assignment_files_unlocked before insert or delete on public.assignment_files
  for each row execute function public.assignment_files_unlocked();
revoke execute on function public.assignment_files_unlocked() from public, anon, authenticated;

-- A sent score and comment can be corrected but never removed; marked work never goes back to being open.
create or replace function public.assignment_marks_kept()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'marked' then
    if new.status <> 'marked' then
      raise exception 'Marked work can''t be reopened' using errcode = '42501';
    end if;
    if (old.score is not null and new.score is null) or (old.comment is not null and coalesce(new.comment, '') = '') then
      raise exception 'Scores and comments can''t be deleted' using errcode = '42501';
    end if;
    if new.score is distinct from old.score or new.comment is distinct from old.comment then
      new.score_updated_at := now();
    end if;
    new.marked_at := old.marked_at;
  end if;
  if new.status = 'marked' and old.status <> 'marked' then
    new.marked_at := coalesce(new.marked_at, now());
  end if;
  return new;
end;
$$;
create trigger assignment_marks_kept before update on public.assignment_recipients
  for each row execute function public.assignment_marks_kept();
revoke execute on function public.assignment_marks_kept() from public, anon, authenticated;

-- Who the user is for one student's copy: 'teacher', 'learner' (the student: an adult learner or a child
-- with their own sign-in), 'parent' (reads only), or null.
create or replace function public.assignment_role(p_recipient uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when a.teacher_id = p_user then 'teacher'
    when s.user_id = p_user then 'learner'
    when s.learner_id = p_user and s.is_self then 'learner'
    when s.learner_id = p_user then 'parent'
  end
  from public.assignment_recipients r
  join public.assignments a on a.id = r.assignment_id
  join public.students s on s.id = r.student_id
  where r.id = p_recipient;
$$;
revoke execute on function public.assignment_role(uuid, uuid) from public, anon;
grant execute on function public.assignment_role(uuid, uuid) to authenticated;

alter table public.assignments enable row level security;
alter table public.assignment_recipients enable row level security;
alter table public.assignment_files enable row level security;

create policy "Teachers read their assignments"
  on public.assignments for select to authenticated
  using (teacher_id = (select auth.uid()));
create policy "Students and parents read assignments set for them"
  on public.assignments for select to authenticated
  using (exists (
    select 1 from public.assignment_recipients r join public.students s on s.id = r.student_id
    where r.assignment_id = assignments.id and (s.user_id = (select auth.uid()) or s.learner_id = (select auth.uid()))
  ));
create policy "People in an assignment read their copy"
  on public.assignment_recipients for select to authenticated
  using (public.assignment_role(id, (select auth.uid())) is not null);
create policy "People in an assignment read its files"
  on public.assignment_files for select to authenticated
  using (public.assignment_role(recipient_id, (select auth.uid())) is not null);

-- No writes from the browser: the server checks who is asking, then writes with the service role.
revoke insert, update, delete, truncate on public.assignments, public.assignment_recipients, public.assignment_files from anon, authenticated;
revoke all on public.assignments, public.assignment_recipients, public.assignment_files from anon;

-- Worksheets and handed-in work. Private: read only through short-lived signed links made by the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assignment-files', 'assignment-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Emails about schoolwork (assignments, and later assessments).
-- Adult learners: on by default. Parents: off by default, like chat. Teachers: the 7 AM daily summary.
alter table public.learners add column email_schoolwork boolean not null default true;
alter table public.learners add column email_child_schoolwork boolean not null default false;
alter table public.teachers add column email_daily_summary boolean not null default true;
alter table public.teachers add column daily_summary_sent_on date;
comment on column public.learners.email_schoolwork is 'Adult learners: emails about new assignments, reminders and marked work.';
comment on column public.learners.email_child_schoolwork is 'Parents: emails about their child''s assignments and assessments (off by default).';
comment on column public.teachers.email_daily_summary is 'The 7 AM email listing work waiting to be marked.';
grant select (email_daily_summary) on public.teachers to authenticated;
grant update (email_daily_summary) on public.teachers to authenticated;
grant select (email_schoolwork, email_child_schoolwork) on public.learners to authenticated;
grant update (email_schoolwork, email_child_schoolwork) on public.learners to authenticated;
