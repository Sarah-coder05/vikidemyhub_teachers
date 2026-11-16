-- Upserts set every column on conflict, including teacher_id. RLS still pins it to the signed-in teacher.
grant update (teacher_id) on table public.teacher_availability to authenticated;
