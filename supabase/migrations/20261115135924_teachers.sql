-- Vikidemy Teachers: teacher accounts
-- Creates public.teachers (one row per auth user), keeps it in sync with auth.users,
-- locks it down with RLS + column grants, and sets up the "avatars" storage bucket.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table public.teachers (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  photo_url text,
  phone text,                                  -- optional, E.164 e.g. +2348012345678
  subjects text[] not null default '{}',
  levels text[] not null default '{}',
  curricula text[] not null default '{}',
  timezone text not null default 'Africa/Lagos',
  plan text not null default 'free' check (plan in ('free', 'basic', 'pro')),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teachers_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$')
);

comment on table public.teachers is 'One row per teacher account. Created automatically when an auth user signs up.';
comment on column public.teachers.plan is 'Billing plan. Only the service role may change it (Paystack webhooks).';

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger teachers_set_updated_at
  before update on public.teachers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Create the teachers row when an auth user is created.
-- Email sign-up passes full_name in user metadata; Google provides
-- full_name/name and avatar_url/picture.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_teacher()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.teachers (id, email, full_name, photo_url)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')), ''),
    nullif(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_teacher();

-- Keep teachers.email in step if the auth email changes.
create or replace function public.handle_teacher_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.teachers set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_teacher_email_change();

-- These run as triggers only; nobody should call them through the API.
revoke execute on function public.handle_new_teacher() from public, anon, authenticated;
revoke execute on function public.handle_teacher_email_change() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.teachers enable row level security;

create policy "Teachers can view their own row"
  on public.teachers for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Teachers can update their own row"
  on public.teachers for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Column-level privileges: clients may only change profile fields.
-- id, email, plan, created_at and updated_at are not client-writable,
-- so `plan` can only be changed with the service role (Paystack webhooks).
-- Rows are created by the trigger, never inserted or deleted from the client.
revoke all on table public.teachers from anon, authenticated;
grant select on table public.teachers to authenticated;
grant update (full_name, photo_url, phone, subjects, levels, curricula, timezone, onboarding_completed)
  on table public.teachers to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: avatars bucket (public read, owner-only writes under {user_id}/)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public buckets serve files by URL without a select policy. This policy only
-- lets a teacher list/read their own folder through the API (needed for upsert).
create policy "Teachers can read their own avatar files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can upload their own avatar"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can replace their own avatar"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can delete their own avatar"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
