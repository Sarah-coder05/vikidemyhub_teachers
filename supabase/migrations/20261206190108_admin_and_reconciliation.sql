-- Admin area, Paystack reconciliation log, suspending teachers and hand adjustments of class credits.
-- Vikidemy Teachers shares Vikidemy Hub's Paystack account: Teachers payments are tagged "VKT-".

-- ---------------------------------------------------------------------------
-- Admins: a role only granted here (by migration), never from the app.
-- ---------------------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
create policy "Admins see their own admin row" on public.admins for select to authenticated using (user_id = (select auth.uid()));
grant select on public.admins to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- The owner's account (Sarah Moses).
insert into public.admins (user_id, full_name)
select id, 'Sarah Moses' from auth.users where lower(email) = 'admin@example.invalid'
on conflict (user_id) do nothing;

-- Admins can read everything the admin area shows. Teachers and learners keep their own policies.
create policy "Admins read all teachers" on public.teachers for select to authenticated using ((select public.is_admin()));
create policy "Admins read all learners" on public.learners for select to authenticated using ((select public.is_admin()));
create policy "Admins read all students" on public.students for select to authenticated using ((select public.is_admin()));
create policy "Admins read all payments" on public.payments for select to authenticated using ((select public.is_admin()));
create policy "Admins read all credit balances" on public.credit_balances for select to authenticated using ((select public.is_admin()));
create policy "Admins read all credit history" on public.credit_ledger for select to authenticated using ((select public.is_admin()));
create policy "Admins read all bookings" on public.bookings for select to authenticated using ((select public.is_admin()));
create policy "Admins read all payout accounts" on public.teacher_payout_accounts for select to authenticated using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Payments: "reversed", and class credits can only ever be added once per payment.
-- ---------------------------------------------------------------------------
alter table public.payments drop constraint payments_status;
alter table public.payments add constraint payments_status check (status in ('pending', 'success', 'failed', 'abandoned', 'reversed'));
create unique index credit_ledger_one_purchase_per_payment on public.credit_ledger (payment_id) where reason = 'bought';
create index payments_created_at_idx on public.payments (created_at desc);

-- ---------------------------------------------------------------------------
-- Credit history: hand adjustments by an admin, with the reason and the admin's name.
-- ---------------------------------------------------------------------------
alter table public.credit_ledger drop constraint credit_ledger_reason;
alter table public.credit_ledger add constraint credit_ledger_reason check (
  reason in ('bought', 'booked', 'cancelled_returned', 'teacher_cancelled', 'moved_to_sibling', 'moved_from_sibling', 'admin_added', 'admin_removed')
);
alter table public.credit_ledger add column note text;
alter table public.credit_ledger add column admin_name text;
alter table public.credit_ledger add constraint credit_ledger_admin_note check (
  reason not in ('admin_added', 'admin_removed') or (char_length(trim(coalesce(note, ''))) >= 3 and admin_name is not null)
);

create or replace function public.admin_adjust_credits(p_student_id uuid, p_teacher_id uuid, p_change integer, p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.credit_balances;
  who text;
  reason text := left(trim(coalesce(p_reason, '')), 500);
begin
  select full_name into who from public.admins where user_id = (select auth.uid());
  if who is null then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_change is null or p_change = 0 or abs(p_change) > 100 then
    raise exception 'Choose how many class credits to add or remove (1 to 100)' using errcode = 'P0001', hint = 'change';
  end if;
  if char_length(reason) < 3 then
    raise exception 'A reason is required' using errcode = 'P0001', hint = 'reason';
  end if;
  select * into b from public.credit_balances where student_id = p_student_id and teacher_id = p_teacher_id for update;
  if not found then
    if p_change < 0 then
      raise exception 'Not enough class credits left to remove' using errcode = 'P0001', hint = 'balance';
    end if;
    insert into public.credit_balances (student_id, teacher_id, credits_purchased) values (p_student_id, p_teacher_id, 0);
    select * into b from public.credit_balances where student_id = p_student_id and teacher_id = p_teacher_id for update;
  end if;
  if b.credits_purchased - b.credits_used + p_change < 0 then
    raise exception 'Not enough class credits left to remove' using errcode = 'P0001', hint = 'balance';
  end if;
  update public.credit_balances set credits_purchased = credits_purchased + p_change
   where student_id = p_student_id and teacher_id = p_teacher_id;
  insert into public.credit_ledger (student_id, teacher_id, change, reason, note, admin_name)
  values (p_student_id, p_teacher_id, p_change, case when p_change > 0 then 'admin_added' else 'admin_removed' end, reason, who);
  return b.credits_purchased - b.credits_used + p_change;
end;
$$;
revoke execute on function public.admin_adjust_credits(uuid, uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, uuid, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Suspending a teacher: their page stops taking bookings, payments and class requests.
-- Classes already booked stay (moving them is still allowed).
-- Teachers can't change these columns (they only have UPDATE on named profile columns).
-- ---------------------------------------------------------------------------
alter table public.teachers add column suspended_at timestamptz;
alter table public.teachers add column suspended_by text;

create or replace function public.admin_set_teacher_suspended(p_teacher_id uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text;
begin
  select full_name into who from public.admins where user_id = (select auth.uid());
  if who is null then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.teachers
     set suspended_at = case when p_suspended then coalesce(suspended_at, now()) else null end,
         suspended_by = case when p_suspended then coalesce(suspended_by, who) else null end
   where id = p_teacher_id;
end;
$$;
revoke execute on function public.admin_set_teacher_suspended(uuid, boolean) from public, anon;
grant execute on function public.admin_set_teacher_suspended(uuid, boolean) to authenticated;

create or replace function public.refuse_if_teacher_suspended()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.teachers where id = new.teacher_id and suspended_at is not null) then
    raise exception 'This teacher isn''t taking new bookings right now' using errcode = 'P0001', hint = 'suspended';
  end if;
  return new;
end;
$$;
create trigger bookings_teacher_not_suspended before insert on public.bookings for each row execute function public.refuse_if_teacher_suspended();
create trigger payments_teacher_not_suspended before insert on public.payments for each row execute function public.refuse_if_teacher_suspended();
create trigger class_requests_teacher_not_suspended before insert on public.class_requests for each row execute function public.refuse_if_teacher_suspended();

-- ---------------------------------------------------------------------------
-- Reconciliation runs: every check of Paystack, by the 15-minute job or the admin's button.
-- ---------------------------------------------------------------------------
create table public.reconciliation_runs (
  id bigint generated always as identity primary key,
  trigger text not null check (trigger in ('schedule', 'daily', 'admin')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  checked integer not null default 0,
  added integer not null default 0,
  skipped integer not null default 0,
  errors integer not null default 0,
  details jsonb not null default '[]'::jsonb,
  error text
);
alter table public.reconciliation_runs enable row level security;
create policy "Admins read reconciliation runs" on public.reconciliation_runs for select to authenticated using ((select public.is_admin()));
grant select on public.reconciliation_runs to authenticated;
create index reconciliation_runs_started_idx on public.reconciliation_runs (started_at desc);

-- Every 15 minutes (Vercel Hobby only allows daily crons). Same Vault secret as the reminders job.
select cron.schedule(
  'paystack-reconcile',
  '*/15 * * * *',
  $cron$
  select net.http_post(
    url := 'https://teachers.vikidemyhub.com/api/cron/reconcile',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);
