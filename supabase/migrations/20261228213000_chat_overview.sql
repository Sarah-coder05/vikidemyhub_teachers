-- The chat list and unread counts in one query (instead of two per chat).
-- Server only: the caller passes which chats and whose unread counts.
create or replace function public.chat_overview(p_user uuid, p_teacher uuid, p_students uuid[])
returns table (
  id uuid,
  teacher_id uuid,
  student_id uuid,
  teacher_name text,
  student_name text,
  last_body text,
  last_sender uuid,
  last_at timestamptz,
  last_file text,
  last_event text,
  last_event_at timestamptz,
  unread integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.teacher_id, c.student_id, c.teacher_name, c.student_name,
         m.body, m.sender_user_id, m.created_at, m.attachment_name, m.event, m.event_starts_at,
         (select count(*)::int from public.messages u
           where u.conversation_id = c.id
             and u.sender_role <> 'system'
             and u.sender_user_id is distinct from p_user
             and u.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz))
  from public.conversations c
  left join public.message_reads r on r.conversation_id = c.id and r.user_id = p_user
  left join lateral (
    select * from public.messages x where x.conversation_id = c.id order by x.created_at desc limit 1
  ) m on true
  where (p_teacher is not null and c.teacher_id = p_teacher)
     or (p_students is not null and c.student_id = any (p_students))
  order by m.created_at desc nulls last;
$$;

revoke execute on function public.chat_overview(uuid, uuid, uuid[]) from public, anon, authenticated;
