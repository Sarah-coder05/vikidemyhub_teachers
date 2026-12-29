-- Assessments: multiple choice, marked automatically on the server (see README "assessments").
-- The answer key (correct_index, explanation) is never readable by students or parents: the server sends
-- questions without it until the answers are released. All writes go through the server.

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null check (kind in ('questions', 'answer_sheet')),
  use_as text not null default 'practice' check (use_as in ('baseline', 'practice', 'test')),
  time_limit_minutes integer check (time_limit_minutes in (10, 20, 30, 45, 60, 120)),
  reveal text not null default 'immediate' check (reveal in ('immediate', 'manual')),
  pdf_path text,
  pdf_name text check (char_length(pdf_name) <= 200),
  question_count integer not null check (question_count between 1 and 200),
  created_at timestamptz not null default now(),
  check (kind = 'questions' or pdf_path is not null)
);
create index assessments_teacher_idx on public.assessments (teacher_id, created_at desc);

create table public.assessment_questions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  position integer not null check (position between 1 and 200),
  text text not null default '' check (char_length(text) <= 3000),
  image_path text,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 0 and 5),
  correct_index integer not null check (correct_index between 0 and 4),
  marks integer not null default 1 check (marks between 1 and 100),
  explanation text check (char_length(explanation) <= 2000),
  unique (assessment_id, position)
);

create table public.assessment_recipients (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  started_at timestamptz,
  submitted_at timestamptz,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  score integer,
  total integer,
  released_at timestamptz,
  score_updated_at timestamptz,
  retake_allowed boolean not null default false,
  attempt integer not null default 1,
  created_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);
create index assessment_recipients_student_idx on public.assessment_recipients (student_id);

-- Who the user is for one student's copy (same shape as assignments and chat).
create or replace function public.assessment_role(p_recipient uuid, p_user uuid)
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
  from public.assessment_recipients r
  join public.assessments a on a.id = r.assessment_id
  join public.students s on s.id = r.student_id
  where r.id = p_recipient;
$$;
revoke execute on function public.assessment_role(uuid, uuid) from public, anon;
grant execute on function public.assessment_role(uuid, uuid) to authenticated;

alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_recipients enable row level security;

create policy "Teachers read their assessments"
  on public.assessments for select to authenticated
  using (teacher_id = (select auth.uid()));
create policy "Students and parents read assessments set for them"
  on public.assessments for select to authenticated
  using (exists (
    select 1 from public.assessment_recipients r join public.students s on s.id = r.student_id
    where r.assessment_id = assessments.id and (s.user_id = (select auth.uid()) or s.learner_id = (select auth.uid()))
  ));
-- Only the teacher reads questions directly; students get them from the server without the answer key.
create policy "Teachers read their questions"
  on public.assessment_questions for select to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_questions.assessment_id and a.teacher_id = (select auth.uid())));
create policy "People in an assessment read their copy"
  on public.assessment_recipients for select to authenticated
  using (public.assessment_role(id, (select auth.uid())) is not null);

revoke insert, update, delete, truncate on public.assessments, public.assessment_questions, public.assessment_recipients from anon, authenticated;
revoke all on public.assessments, public.assessment_questions, public.assessment_recipients from anon;

-- Question pictures and past-paper PDFs (up to 20 MB). Private; read through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assessment-files', 'assessment-files', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv', 'text/plain'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
