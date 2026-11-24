-- Teacher banner (like a LinkedIn banner) and brand colour for their profile and learners' pages.

alter table public.teachers
  add column banner_url text
    constraint teachers_banner_url check (banner_url is null or banner_url ~ '^https://'),
  add column brand_color text
    constraint teachers_brand_color check (
      brand_color is null or brand_color in ('#C2410C', '#11809F', '#6D28D9', '#15803D', '#1F2A44', '#BE185D')
    );

comment on column public.teachers.banner_url is 'Uploaded banner, 1600x440 WebP (a -800.webp copy sits next to it for phones). Null: the automatic banner is shown.';
comment on column public.teachers.brand_color is 'Colour for the teacher''s profile and their learners'' pages, from a fixed list (all pass 4.5:1 with white). Null: the website colour.';

grant update (banner_url, brand_color) on table public.teachers to authenticated;
grant select (banner_url, brand_color) on table public.teachers to anon;

-- Storage: banners bucket (public read, owner-only writes under {user_id}/).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('banners', 'banners', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Teachers can read their own banner files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'banners' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can upload their own banner"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'banners' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can replace their own banner"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'banners' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'banners' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Teachers can delete their own banner"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'banners' and (storage.foldername(name))[1] = (select auth.uid())::text);
