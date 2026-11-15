-- Get paid: a teacher's price, their class bundles and the bank account Paystack pays out to.

-- ---------------------------------------------------------------------------
-- Price per 60-minute class, in whole naira. Null until the teacher sets it.
-- ---------------------------------------------------------------------------
alter table public.teachers
  add column class_price_ngn integer
    constraint teachers_class_price_range check (class_price_ngn between 1000 and 200000);

grant update (class_price_ngn) on table public.teachers to authenticated;

-- ---------------------------------------------------------------------------
-- Bundles: 4, 8 or 12 classes, each with its own discount and on/off switch.
-- No rows yet means the defaults (4 at 0%, 8 at 5%, 12 at 10%, all on).
-- ---------------------------------------------------------------------------
create table public.teacher_bundles (
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  classes smallint not null constraint teacher_bundles_classes check (classes in (4, 8, 12)),
  discount_percent smallint not null default 0
    constraint teacher_bundles_discount check (discount_percent between 0 and 30 and discount_percent % 5 = 0),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (teacher_id, classes)
);

create trigger teacher_bundles_set_updated_at
  before update on public.teacher_bundles
  for each row execute function public.set_updated_at();

alter table public.teacher_bundles enable row level security;

create policy "Teachers manage their own bundles"
  on public.teacher_bundles for all
  to authenticated
  using ((select auth.uid()) = teacher_id)
  with check ((select auth.uid()) = teacher_id);

revoke all on table public.teacher_bundles from anon, authenticated;
grant select, insert, update on table public.teacher_bundles to authenticated;

-- ---------------------------------------------------------------------------
-- Payout account. Written only by the server after Paystack confirms the account
-- (service role), so a teacher can't point payouts at an account Paystack didn't check.
-- Only the last 4 digits of the account number are kept here; Paystack holds the rest.
-- ---------------------------------------------------------------------------
create table public.teacher_payout_accounts (
  teacher_id uuid primary key references public.teachers (id) on delete cascade,
  bank_code text not null,
  bank_name text not null,
  account_last4 text not null constraint payout_last4 check (account_last4 ~ '^[0-9]{4}$'),
  account_name text not null,
  paystack_subaccount_code text not null unique,
  -- Test-mode and live-mode subaccounts are separate in Paystack.
  paystack_mode text not null constraint payout_mode check (paystack_mode in ('test', 'live')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger teacher_payout_accounts_set_updated_at
  before update on public.teacher_payout_accounts
  for each row execute function public.set_updated_at();

alter table public.teacher_payout_accounts enable row level security;

create policy "Teachers view their own payout account"
  on public.teacher_payout_accounts for select
  to authenticated
  using ((select auth.uid()) = teacher_id);

revoke all on table public.teacher_payout_accounts from anon, authenticated;
grant select on table public.teacher_payout_accounts to authenticated;
