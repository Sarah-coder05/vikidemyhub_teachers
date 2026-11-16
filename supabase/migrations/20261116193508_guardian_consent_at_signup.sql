-- A parent signing up (or adding a child) ticks the consent box; record it on each child.
-- Children created at sign-up get it from the account's accepted terms.
create or replace function public.set_guardian_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.is_self and new.guardian_consent_at is null then
    select case when l.terms_accepted_at is not null then now() end into new.guardian_consent_at
      from public.learners l where l.id = new.learner_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.set_guardian_consent() from public, anon, authenticated;

create trigger students_guardian_consent
  before insert on public.students
  for each row execute function public.set_guardian_consent();

-- Children already on accounts that accepted the terms at sign-up.
update public.students s set guardian_consent_at = l.terms_accepted_at
  from public.learners l
 where l.id = s.learner_id and not s.is_self and s.guardian_consent_at is null and l.terms_accepted_at is not null;
