-- Learners (parents or adult learners), the students they sign up, payments for class bundles,
-- and each student's class balance with a teacher.

-- ---------------------------------------------------------------------------
-- Learner accounts. One per auth user who signed up as a learner (not a teacher).
-- ---------------------------------------------------------------------------
create table public.learners (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text constraint learners_name_length check (char_length(full_name) <= 80),
  terms_accepted_at timestamptz,
  terms_version text,
  privacy_version text,
  cross_border_consent_at timestamptz,
  marketing_opt_in boolean not null default false,
  marketing_opt_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger learners_set_updated_at
  before update on public.learners
  for each row execute function public.set_updated_at();

alter table public.learners enable row level security;

create policy "Learners view their own account"
  on public.learners for select to authenticated
  using ((select auth.uid()) = id);

create policy "Learners update their own account"
  on public.learners for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

revoke all on table public.learners from anon, authenticated;
grant select on table public.learners to authenticated;
grant update (full_name) on table public.learners to authenticated;

-- ---------------------------------------------------------------------------
-- Students: the person taking classes. A parent's child, or the learner themself ("Me").
-- ---------------------------------------------------------------------------
create table public.students (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  first_name text not null constraint students_first_name check (char_length(trim(first_name)) between 1 and 40),
  level text constraint students_level check (char_length(level) <= 40),
  is_self boolean not null default false,
  created_at timestamptz not null default now()
);

create index students_learner_id_idx on public.students (learner_id);

alter table public.students enable row level security;

create policy "Learners manage their own students"
  on public.students for all to authenticated
  using ((select auth.uid()) = learner_id)
  with check ((select auth.uid()) = learner_id);

revoke all on table public.students from anon, authenticated;
grant select, insert, update on table public.students to authenticated;

-- At most 10 students per learner.
create or replace function public.limit_students()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.students where learner_id = new.learner_id) >= 10 then
    raise exception 'You can add up to 10 learners' using errcode = 'P0001', hint = 'too_many_students';
  end if;
  return new;
end;
$$;
revoke execute on function public.limit_students() from public, anon, authenticated;

create trigger students_limit
  before insert on public.students
  for each row execute function public.limit_students();

-- ---------------------------------------------------------------------------
-- Payments. Created and updated only by the server (service role), after checking with Paystack.
-- Amounts are in kobo. The split is recorded as quoted at checkout.
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  learner_id uuid references public.learners (id) on delete set null,
  student_id uuid references public.students (id) on delete set null,
  teacher_id uuid references public.teachers (id) on delete set null,
  student_name text not null,
  payer_name text,
  payer_email text not null,
  classes smallint not null constraint payments_classes check (classes in (4, 8, 12)),
  discount_percent smallint not null,
  amount_kobo integer not null constraint payments_amount check (amount_kobo > 0),
  paystack_fee_kobo integer not null,
  vikidemy_fee_kobo integer not null,
  teacher_share_kobo integer not null,
  paystack_subaccount_code text not null,
  paystack_mode text not null constraint payments_mode check (paystack_mode in ('test', 'live')),
  status text not null default 'pending' constraint payments_status check (status in ('pending', 'success', 'failed', 'abandoned')),
  paystack_transaction_id bigint,
  channel text,
  paid_at timestamptz,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_learner_id_idx on public.payments (learner_id, created_at desc);
create index payments_teacher_id_idx on public.payments (teacher_id, created_at desc);
create index payments_pending_idx on public.payments (created_at) where status = 'pending';

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

alter table public.payments enable row level security;

create policy "Learners view their own payments"
  on public.payments for select to authenticated
  using ((select auth.uid()) = learner_id);

create policy "Teachers view payments for their classes"
  on public.payments for select to authenticated
  using ((select auth.uid()) = teacher_id);

revoke all on table public.payments from anon, authenticated;
grant select on table public.payments to authenticated;

-- ---------------------------------------------------------------------------
-- Class balances: how many classes a student has bought and used with a teacher.
-- Changed only by the server (confirm_payment now; booking later).
-- ---------------------------------------------------------------------------
create table public.class_balances (
  student_id uuid not null references public.students (id) on delete cascade,
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  classes_purchased integer not null default 0 constraint balances_purchased check (classes_purchased >= 0),
  classes_used integer not null default 0 constraint balances_used check (classes_used >= 0 and classes_used <= classes_purchased),
  updated_at timestamptz not null default now(),
  primary key (student_id, teacher_id)
);

create index class_balances_teacher_id_idx on public.class_balances (teacher_id);

create trigger class_balances_set_updated_at
  before update on public.class_balances
  for each row execute function public.set_updated_at();

alter table public.class_balances enable row level security;

create policy "Learners view their students' balances"
  on public.class_balances for select to authenticated
  using (exists (select 1 from public.students s where s.id = student_id and s.learner_id = (select auth.uid())));

create policy "Teachers view balances for their classes"
  on public.class_balances for select to authenticated
  using ((select auth.uid()) = teacher_id);

revoke all on table public.class_balances from anon, authenticated;
grant select on table public.class_balances to authenticated;

-- ---------------------------------------------------------------------------
-- Mark a payment paid and add the classes, exactly once (safe to call again for the same reference).
-- Only the server may call it, after Paystack has confirmed the payment.
-- Returns true if this call is the one that confirmed it.
-- ---------------------------------------------------------------------------
create or replace function public.confirm_payment(
  p_reference text,
  p_transaction_id bigint,
  p_channel text,
  p_paid_at timestamptz,
  p_paystack_fee_kobo integer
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
     set status = 'success',
         paystack_transaction_id = p_transaction_id,
         channel = p_channel,
         paid_at = coalesce(p_paid_at, now()),
         paystack_fee_kobo = coalesce(p_paystack_fee_kobo, paystack_fee_kobo),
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
  end if;
  return true;
end;
$$;
revoke execute on function public.confirm_payment(text, bigint, text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.confirm_payment(text, bigint, text, timestamptz, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Sign-up: learners (user metadata account_type = 'learner') get a learner row and their first
-- student; everyone else gets a teacher row, as before.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  accepted boolean := coalesce((meta ->> 'terms_accepted')::boolean, false)
    and public.is_valid_legal_version(meta ->> 'terms_version')
    and public.is_valid_legal_version(meta ->> 'privacy_version');
  marketing boolean := accepted and coalesce((meta ->> 'marketing_opt_in')::boolean, false);
  display_name text := nullif(left(trim(coalesce(meta ->> 'full_name', meta ->> 'name')), 80), '');
  student_name text;
begin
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
$$;
revoke execute on function public.handle_new_teacher() from public, anon, authenticated;

-- Keep a learner's email in step with their login email.
create or replace function public.handle_learner_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.learners set email = new.email where id = new.id;
  return new;
end;
$$;
revoke execute on function public.handle_learner_email_change() from public, anon, authenticated;

create trigger on_auth_user_email_changed_learner
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_learner_email_change();
