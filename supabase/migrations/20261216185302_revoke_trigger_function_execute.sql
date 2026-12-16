-- refuse_if_teacher_suspended is a trigger function: nobody should call it through the API.
-- Triggers still fire without EXECUTE, since Postgres doesn't check it when a trigger runs.
revoke execute on function public.refuse_if_teacher_suspended() from public, anon, authenticated;
