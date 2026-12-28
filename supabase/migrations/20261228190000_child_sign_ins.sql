-- Children sign in as themselves (for chat; see README "Step 0").
-- A parent sets up a sign-in for a child from Settings. The server creates the auth user
-- (account_type 'child') and links it here. Only the server may set or change the link.

alter table public.students
  add column user_id uuid unique references auth.users (id) on delete set null,
  add column username text unique constraint students_username check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$');

comment on column public.students.user_id is 'The child''s own sign-in, if the parent set one up. Set only by the server.';
comment on column public.students.username is 'The child''s sign-in name (lowercase), used instead of an email. Set only by the server.';

-- Only the service role may set or change a student's sign-in.
create or replace function public.guard_student_sign_in()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.user_id is not null or new.username is not null then
      raise exception 'Only Vikidemy can set up a sign-in' using errcode = '42501';
    end if;
  elsif new.user_id is distinct from old.user_id or new.username is distinct from old.username then
    raise exception 'Only Vikidemy can change a sign-in' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger students_guard_sign_in
  before insert or update on public.students
  for each row execute function public.guard_student_sign_in();

revoke execute on function public.guard_student_sign_in() from public, anon, authenticated;

-- A child's auth user gets no teacher or learner row.
create or replace function public.handle_new_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  accepted boolean := coalesce((meta ->> 'terms_accepted')::boolean, false)
    and public.is_valid_legal_version(meta ->> 'terms_version')
    and public.is_valid_legal_version(meta ->> 'privacy_version');
  marketing boolean := accepted and coalesce((meta ->> 'marketing_opt_in')::boolean, false);
  display_name text := nullif(left(trim(coalesce(meta ->> 'full_name', meta ->> 'name')), 80), '');
  student_name text;
begin
  if meta ->> 'account_type' = 'child' then
    return new;
  end if;

  if meta ->> 'account_type' = 'learner' then
    insert into public.learners (
      id, email, full_name,
      terms_accepted_at, terms_version, privacy_version, cross_border_consent_at,
      marketing_opt_in, marketing_opt_in_at
    )
    values (
      new.id, new.email, display_name,
      case when accepted then now() end,
      case when accepted then meta ->> 'terms_version' end,
      case when accepted then meta ->> 'privacy_version' end,
      case when accepted then now() end,
      marketing,
      case when marketing then now() end
    )
    on conflict (id) do nothing;

    student_name := nullif(left(trim(coalesce(meta ->> 'student_first_name', split_part(coalesce(display_name, ''), ' ', 1))), 40), '');
    if student_name is not null then
      insert into public.students (learner_id, first_name, level, is_self)
      values (
        new.id,
        student_name,
        nullif(left(trim(meta ->> 'student_level'), 40), ''),
        coalesce((meta ->> 'student_is_self')::boolean, false)
      );
    end if;
    return new;
  end if;

  insert into public.teachers (
    id, email, full_name, photo_url,
    terms_accepted_at, terms_version, privacy_version, cross_border_consent_at,
    marketing_opt_in, marketing_opt_in_at
  )
  values (
    new.id,
    new.email,
    display_name,
    nullif(coalesce(meta ->> 'avatar_url', meta ->> 'picture'), ''),
    case when accepted then now() end,
    case when accepted then meta ->> 'terms_version' end,
    case when accepted then meta ->> 'privacy_version' end,
    case when accepted then now() end,
    marketing,
    case when marketing then now() end
  )
  on conflict (id) do nothing;
  return new;
end;
$function$;

-- What a signed-in child may read: their own student row, their classes, how many classes they have left,
-- and who joined their classes. Never payments, the credit history, siblings or the parent's account.
create policy "Children read their own student row"
  on public.students for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Children view their own bookings"
  on public.bookings for select to authenticated
  using (student_id in (select s.id from public.students s where s.user_id = (select auth.uid())));

create policy "Children view their own class credits"
  on public.credit_balances for select to authenticated
  using (student_id in (select s.id from public.students s where s.user_id = (select auth.uid())));

create policy "Children read attendance for their classes"
  on public.class_attendance for select to authenticated
  using (exists (
    select 1 from public.bookings b join public.students s on s.id = b.student_id
    where b.id = class_attendance.booking_id and s.user_id = (select auth.uid())
  ));
