-- Free month for teachers: 30 days with no Vikidemy fee, starting at their first successful live
-- learner payment. During it payments have no Vikidemy split (the teacher still bears Paystack's
-- charge) and bundles are capped at 8 class credits. After trial_ends_at the 5% split applies again.

alter table public.teachers add column trial_started_at timestamptz;
alter table public.teachers add column trial_ends_at timestamptz;
-- Which trial email was sent last ('7d', '1d' or 'ended'), so each goes out once.
alter table public.teachers add column trial_email_sent text check (trial_email_sent in ('7d', '1d', 'ended'));
alter table public.teachers add constraint teachers_trial_dates check (
  (trial_started_at is null and trial_ends_at is null) or (trial_started_at is not null and trial_ends_at > trial_started_at)
);
-- Teachers only have UPDATE on named profile columns, so they can't change these.

-- A trial payment carries no Vikidemy fee and at most 8 class credits.
alter table public.payments add column trial boolean not null default false;
alter table public.payments add constraint payments_trial_rules check (not trial or (vikidemy_fee_kobo = 0 and credits <= 8));

-- confirm_payment, as before, plus: the first successful live payment starts the teacher's free month.
create or replace function public.confirm_payment(p_reference text, p_transaction_id bigint, p_channel text, p_paid_at timestamptz, p_paystack_fee_kobo integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.payments;
begin
  update public.payments
     set status = 'success', paystack_transaction_id = p_transaction_id, channel = p_channel,
         paid_at = coalesce(p_paid_at, now()), paystack_fee_kobo = coalesce(p_paystack_fee_kobo, paystack_fee_kobo),
         last_checked_at = now()
   where reference = p_reference and status <> 'success'
   returning * into p;
  if not found then
    return false;
  end if;
  if p.student_id is not null and p.teacher_id is not null then
    insert into public.credit_balances (student_id, teacher_id, credits_purchased)
    values (p.student_id, p.teacher_id, p.credits)
    on conflict (student_id, teacher_id)
    do update set credits_purchased = public.credit_balances.credits_purchased + excluded.credits_purchased;
    insert into public.credit_ledger (student_id, teacher_id, change, reason, payment_id)
    values (p.student_id, p.teacher_id, p.credits, 'bought', p.id);
  end if;
  if p.teacher_id is not null and p.paystack_mode = 'live' then
    update public.teachers
       set trial_started_at = p.paid_at, trial_ends_at = p.paid_at + interval '30 days'
     where id = p.teacher_id and trial_started_at is null;
  end if;
  return true;
end;
$$;
