-- Specific grades (replacing broad "levels") and teacher house rules.

-- ---------------------------------------------------------------------------
-- Grades
-- ---------------------------------------------------------------------------
-- Same list and order as src/lib/grades.ts.
create or replace function public.valid_grades()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'Nursery', 'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
    'JSS 1', 'JSS 2', 'JSS 3', 'SS 1', 'SS 2', 'SS 3',
    'WAEC / NECO', 'JAMB', 'IGCSE', 'A level', 'Adults'
  ]::text[];
$$;

alter table public.teachers
  add column grades text[] not null default '{}'
  constraint teachers_grades_valid check (grades <@ public.valid_grades());

comment on column public.teachers.grades is 'Exact grades taught, from public.valid_grades(). Replaces levels (kept for now, no longer used).';
comment on column public.teachers.levels is 'Deprecated: broad levels from before grades. Use grades.';

-- Old levels → grades, kept in the fixed order. Matched case-insensitively ("Junior Secondary" too).
with level_map(level, grade) as (
  values
    ('early years', 'Nursery'),
    ('primary', 'Primary 1'), ('primary', 'Primary 2'), ('primary', 'Primary 3'),
    ('primary', 'Primary 4'), ('primary', 'Primary 5'), ('primary', 'Primary 6'),
    ('junior secondary', 'JSS 1'), ('junior secondary', 'JSS 2'), ('junior secondary', 'JSS 3'),
    ('senior secondary', 'SS 1'), ('senior secondary', 'SS 2'), ('senior secondary', 'SS 3'),
    ('exam prep (waec, jamb, igcse)', 'WAEC / NECO'), ('exam prep (waec, jamb, igcse)', 'JAMB'),
    ('exam prep (waec, jamb, igcse)', 'IGCSE'),
    ('adults', 'Adults')
  )
update public.teachers t
   set grades = coalesce((
     select array_agg(g.grade order by g.ord)
       from unnest(public.valid_grades()) with ordinality as g(grade, ord)
      where g.grade in (select m.grade from level_map m where m.level in (select lower(l) from unnest(t.levels) l))
   ), '{}')
 where cardinality(t.levels) > 0;

-- Teachers edit their grades; visitors can read them on public profiles.
grant update (grades) on table public.teachers to authenticated;
grant select (grades) on table public.teachers to anon;

-- Learners' class names now match the grade list.
update public.students set level = case level
    when 'SSS 1' then 'SS 1'
    when 'SSS 2' then 'SS 2'
    when 'SSS 3' then 'SS 3'
    when 'Adult learner' then 'Adults'
    when 'University' then 'Adults'
    else level
  end
 where level in ('SSS 1', 'SSS 2', 'SSS 3', 'Adult learner', 'University');

-- ---------------------------------------------------------------------------
-- House rules
-- ---------------------------------------------------------------------------
create table public.teacher_house_rules (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  kind text not null constraint house_rules_kind check (kind in ('do', 'dont')),
  text varchar(100) not null constraint house_rules_text check (char_length(trim(text)) between 1 and 100),
  position int not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.teacher_house_rules is
  'A teacher''s own "house rules" (do / don''t) shown on their profile and agreed at checkout. Never covers payments or cancellations; those follow the terms.';

create index teacher_house_rules_teacher_idx on public.teacher_house_rules (teacher_id, kind, position);

alter table public.teacher_house_rules enable row level security;

-- Reads the teacher row without the caller's RLS (learners can't see teacher rows directly).
create or replace function private.teacher_is_public(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.teachers t where t.id = tid and t.is_public);
$$;
revoke all on function private.teacher_is_public(uuid) from public;
grant execute on function private.teacher_is_public(uuid) to anon, authenticated;

create policy "Teachers manage their own house rules"
  on public.teacher_house_rules for all
  to authenticated
  using ((select auth.uid()) = teacher_id)
  with check ((select auth.uid()) = teacher_id);

create policy "Anyone can read house rules on public profiles"
  on public.teacher_house_rules for select
  to anon, authenticated
  using (private.teacher_is_public(teacher_id));

revoke all on table public.teacher_house_rules from anon, authenticated;
grant select on table public.teacher_house_rules to anon;
grant select, insert, update, delete on table public.teacher_house_rules to authenticated;

-- At most 6 of each kind.
create or replace function public.limit_house_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (
    select count(*) from public.teacher_house_rules
     where teacher_id = new.teacher_id and kind = new.kind and id <> new.id
  ) >= 6 then
    raise exception 'You can add up to 6 rules in each list.' using errcode = 'P0001', hint = 'too_many_house_rules';
  end if;
  return new;
end;
$$;
revoke execute on function public.limit_house_rules() from public, anon, authenticated;

create trigger teacher_house_rules_limit
  before insert or update on public.teacher_house_rules
  for each row execute function public.limit_house_rules();

-- Replaces the signed-in teacher's rules in one go (the "Save changes" bar). Runs as the caller, so RLS applies.
create or replace function public.replace_house_rules(p_do text[], p_dont text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_do), 0) > 6 or coalesce(cardinality(p_dont), 0) > 6 then
    raise exception 'You can add up to 6 rules in each list.' using errcode = 'P0001', hint = 'too_many_house_rules';
  end if;
  delete from public.teacher_house_rules where teacher_id = uid;
  insert into public.teacher_house_rules (teacher_id, kind, text, position)
  select uid, 'do', r.text, r.ord - 1 from unnest(coalesce(p_do, '{}')) with ordinality as r(text, ord)
  union all
  select uid, 'dont', r.text, r.ord - 1 from unnest(coalesce(p_dont, '{}')) with ordinality as r(text, ord);
end;
$$;
revoke all on function public.replace_house_rules(text[], text[]) from public, anon;
grant execute on function public.replace_house_rules(text[], text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- What the learner agreed to at checkout
-- ---------------------------------------------------------------------------
alter table public.payments add column house_rules_snapshot jsonb;
comment on column public.payments.house_rules_snapshot is
  'Copy of the teacher''s house rules the payer agreed to ({do, dont, version, agreed_at}); null if the teacher had none. Later edits never change it.';
