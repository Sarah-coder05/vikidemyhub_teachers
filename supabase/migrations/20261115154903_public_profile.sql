-- Public teacher profiles: profile fields, certifications, class requests and storage.

-- ---------------------------------------------------------------------------
-- Profile fields on teachers
-- ---------------------------------------------------------------------------
alter table public.teachers
  add column headline text constraint teachers_headline_len check (char_length(headline) <= 80),
  add column about text constraint teachers_about_len check (char_length(about) <= 1000),
  add column years_teaching int constraint teachers_years_range check (years_teaching between 0 and 70),
  add column city text constraint teachers_city_len check (char_length(city) <= 80),
  add column country text constraint teachers_country_len check (char_length(country) <= 80),
  add column languages text[] not null default '{}'
    constraint teachers_languages_count check (cardinality(languages) <= 15),
  -- Intro video lives in Cloudinary; the server verifies duration and size before saving.
  add column intro_video_url text constraint teachers_video_url check (intro_video_url ~ '^https://res\.cloudinary\.com/'),
  add column intro_video_duration_s int constraint teachers_video_duration check (intro_video_duration_s between 1 and 120),
  add column intro_video_public_id text,
  add column intro_video_filename text,
  add column intro_video_bytes bigint,
  add column intro_video_uploaded_at timestamptz,
  add column public_slug text unique
    constraint teachers_slug_format check (public_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(public_slug) between 3 and 40),
  add column is_public boolean not null default false,
  add column accepts_requests boolean not null default true;

-- A profile can only be (or stay) public while it has a photo, headline, About and a subject.
create or replace function public.check_public_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_public and (
    new.photo_url is null
    or coalesce(trim(new.headline), '') = ''
    or coalesce(trim(new.about), '') = ''
    or cardinality(new.subjects) = 0
    or new.public_slug is null
  ) then
    raise exception 'A public profile needs a photo, headline, About me, at least one subject and a link.'
      using errcode = 'P0001', hint = 'profile_incomplete';
  end if;
  return new;
end;
$$;

create trigger teachers_check_public_profile
  before insert or update on public.teachers
  for each row execute function public.check_public_profile();

-- Teachers may edit their own profile fields (plan and consent columns stay locked).
grant update (
  headline, about, years_teaching, city, country, languages,
  intro_video_url, intro_video_duration_s, intro_video_public_id, intro_video_filename,
  intro_video_bytes, intro_video_uploaded_at,
  public_slug, is_public, accepts_requests
) on table public.teachers to authenticated;

-- Visitors (not signed in) can read the public parts of public profiles only.
-- No email, phone, plan or consent data is exposed.
grant select (
  id, full_name, photo_url, subjects, levels, curricula, timezone,
  headline, about, years_teaching, city, country, languages,
  intro_video_url, intro_video_duration_s, public_slug, is_public, accepts_requests
) on table public.teachers to anon;

create policy "Anyone can view public profiles"
  on public.teachers for select
  to anon
  using (is_public);

-- ---------------------------------------------------------------------------
-- Certifications
-- ---------------------------------------------------------------------------
create table public.teacher_certifications (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  title text not null constraint certs_title_len check (char_length(trim(title)) between 1 and 120),
  issuer text constraint certs_issuer_len check (char_length(issuer) <= 120),
  year int constraint certs_year_range check (year between 1950 and 2100),
  file_url text constraint certs_file_url check (file_url ~ '^https://'),
  file_path text,
  file_name text,
  created_at timestamptz not null default now()
);

create index teacher_certifications_teacher_id_idx on public.teacher_certifications (teacher_id);

alter table public.teacher_certifications enable row level security;

create policy "Teachers manage their own certifications"
  on public.teacher_certifications for all
  to authenticated
  using ((select auth.uid()) = teacher_id)
  with check ((select auth.uid()) = teacher_id);

create policy "Anyone can view certifications of public teachers"
  on public.teacher_certifications for select
  to anon
  using (exists (select 1 from public.teachers t where t.id = teacher_id and t.is_public));

revoke all on table public.teacher_certifications from anon, authenticated;
grant select, insert, update, delete on table public.teacher_certifications to authenticated;
grant select (id, teacher_id, title, issuer, year, file_url, file_name, created_at)
  on table public.teacher_certifications to anon;

-- At most 20 certifications per teacher.
create or replace function public.limit_certifications()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.teacher_certifications where teacher_id = new.teacher_id) >= 20 then
    raise exception 'You can add up to 20 certifications.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger teacher_certifications_limit
  before insert on public.teacher_certifications
  for each row execute function public.limit_certifications();

-- ---------------------------------------------------------------------------
-- Class requests from the public profile
-- ---------------------------------------------------------------------------
create table public.class_requests (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers (id) on delete cascade,
  name text not null constraint requests_name_len check (char_length(trim(name)) between 1 and 100),
  email text not null constraint requests_email_format check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject text constraint requests_subject_len check (char_length(subject) <= 80),
  level text constraint requests_level_len check (char_length(level) <= 80),
  message text constraint requests_message_len check (char_length(message) <= 1000),
  consent_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);

create index class_requests_teacher_id_idx on public.class_requests (teacher_id, created_at desc);

alter table public.class_requests enable row level security;

create policy "Teachers view their own class requests"
  on public.class_requests for select
  to authenticated
  using ((select auth.uid()) = teacher_id);

create policy "Teachers update their own class requests"
  on public.class_requests for update
  to authenticated
  using ((select auth.uid()) = teacher_id)
  with check ((select auth.uid()) = teacher_id);

-- Policies run as the caller, and a signed-in teacher can only read their own teachers row,
-- so the "is this teacher public and accepting requests?" check runs as a definer function
-- in a schema the API doesn't expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create or replace function private.teacher_accepts_requests(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.teachers t where t.id = tid and t.is_public and t.accepts_requests);
$$;

revoke execute on function private.teacher_accepts_requests(uuid) from public;
grant execute on function private.teacher_accepts_requests(uuid) to anon, authenticated;

-- Anyone can send a request to a public teacher who accepts requests.
create policy "Anyone can request a class from a public teacher"
  on public.class_requests for insert
  to anon, authenticated
  with check (status = 'new' and private.teacher_accepts_requests(teacher_id));

revoke all on table public.class_requests from anon, authenticated;
grant insert (teacher_id, name, email, subject, level, message) on table public.class_requests to anon, authenticated;
grant select on table public.class_requests to authenticated;
grant update (status) on table public.class_requests to authenticated;

-- Basic abuse protection: 3 requests per email per teacher per day, 30 per teacher per day.
create or replace function public.limit_class_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.class_requests
      where teacher_id = new.teacher_id and lower(email) = lower(new.email)
        and created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.class_requests
      where teacher_id = new.teacher_id and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many requests. Please try again tomorrow.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  new.status := 'new';
  new.consent_at := now();
  new.created_at := now();
  return new;
end;
$$;

revoke execute on function public.limit_class_requests() from public, anon, authenticated;

create trigger class_requests_limit
  before insert on public.class_requests
  for each row execute function public.limit_class_requests();

-- ---------------------------------------------------------------------------
-- Storage: certificates (public read so parents can open them; owner-only writes)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certificates', 'certificates', true, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Teachers can read their own certificate files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'certificates' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can upload their own certificates"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'certificates' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can replace their own certificates"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'certificates' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'certificates' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can delete their own certificates"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'certificates' and (storage.foldername(name))[1] = (select auth.uid())::text);
