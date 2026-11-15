-- Terms of Service / Privacy Policy consent, cross-border data consent and marketing opt-in.
-- Timestamps are always set by the database (now()), never sent by the client.

alter table public.teachers
  add column terms_accepted_at timestamptz,
  add column terms_version text,
  add column privacy_version text,
  add column cross_border_consent_at timestamptz,
  add column marketing_opt_in boolean not null default false,
  add column marketing_opt_in_at timestamptz;

comment on column public.teachers.terms_version is 'Version (YYYY-MM-DD) of the Terms of Service the teacher accepted.';
comment on column public.teachers.cross_border_consent_at is 'When the teacher consented to their data being stored outside Nigeria.';

-- Versions are dates like 2026-11-15 and can't be in the future.
create or replace function public.is_valid_legal_version(v text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select v ~ '^\d{4}-\d{2}-\d{2}$' and v::date <= (now() at time zone 'utc')::date + 1;
$$;

-- ---------------------------------------------------------------------------
-- Email sign-up: consent arrives in user metadata from the sign-up server action
-- (the only time we can record it, because there's no session until the email is confirmed).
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
begin
  insert into public.teachers (
    id, email, full_name, photo_url,
    terms_accepted_at, terms_version, privacy_version, cross_border_consent_at,
    marketing_opt_in, marketing_opt_in_at
  )
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(meta ->> 'full_name', meta ->> 'name')), ''),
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

-- ---------------------------------------------------------------------------
-- Signed-in consent (Google sign-up, /accept-terms, re-acceptance of new versions).
-- The only way a client can write the consent columns.
-- ---------------------------------------------------------------------------
create or replace function public.accept_terms(
  p_terms_version text,
  p_privacy_version text,
  p_marketing_opt_in boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if not public.is_valid_legal_version(p_terms_version) or not public.is_valid_legal_version(p_privacy_version) then
    raise exception 'Invalid terms or privacy version' using errcode = '22023';
  end if;

  update public.teachers
  set terms_accepted_at = now(),
      terms_version = p_terms_version,
      privacy_version = p_privacy_version,
      cross_border_consent_at = now(),
      marketing_opt_in = coalesce(p_marketing_opt_in, false),
      marketing_opt_in_at = case
        when coalesce(p_marketing_opt_in, false) and not marketing_opt_in then now()
        when coalesce(p_marketing_opt_in, false) then marketing_opt_in_at
        else null
      end
  where id = uid;
end;
$$;

revoke execute on function public.accept_terms(text, text, boolean) from public, anon;
grant execute on function public.accept_terms(text, text, boolean) to authenticated;

revoke execute on function public.is_valid_legal_version(text) from public, anon, authenticated;
-- The consent columns get no UPDATE grant, so they can only change through accept_terms().
