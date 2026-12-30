-- Only the Vikidemy Teachers account (vikidemyteacher@gmail.com) is an admin.
-- Removes the admin role from every other account (ikesarah5@gmail.com stays a teacher).
delete from public.admins
where user_id not in (select id from auth.users where email = 'vikidemyteacher@gmail.com');
