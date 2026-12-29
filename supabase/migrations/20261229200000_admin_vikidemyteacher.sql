-- A second admin: the Vikidemy Teachers business account (admin only; not a teacher or a family).
insert into public.admins (user_id, full_name)
select id, 'Vikidemy Teachers' from auth.users where lower(email) = 'vikidemyteacher@gmail.com'
on conflict (user_id) do nothing;
