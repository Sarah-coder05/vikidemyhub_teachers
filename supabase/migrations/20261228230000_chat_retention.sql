-- Chats are permanent while both accounts are open. When the teacher's or the student's account is
-- deleted, the chat is kept for 2 years as a safety record, then deleted (with its photos, PDFs and reports).
-- Only purge_closed_chats() can delete messages; every other edit or delete is still refused.

alter table public.conversations add column closed_at timestamptz;
comment on column public.conversations.closed_at is 'When the teacher''s or student''s account was deleted. The chat is deleted 2 years later.';

create or replace function public.conversations_mark_closed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.closed_at is null and (new.teacher_id is null or new.student_id is null) then
    new.closed_at := now();
  end if;
  return new;
end;
$$;

create trigger conversations_mark_closed before update of teacher_id, student_id on public.conversations
  for each row execute function public.conversations_mark_closed();
revoke execute on function public.conversations_mark_closed() from public, anon, authenticated;

-- Messages stay permanent, except inside the 2-year clean-up below.
create or replace function public.messages_are_permanent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and current_setting('vikidemy.chat_purge', true) = 'on' then
    return old;
  end if;
  raise exception 'Messages can''t be edited or deleted' using errcode = '42501';
end;
$$;

-- Server only (called by the message-email job). Returns the files to remove from storage.
create or replace function public.purge_closed_chats()
returns table (attachment_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_chats uuid[];
begin
  select coalesce(array_agg(id), '{}') into old_chats
  from public.conversations
  where closed_at is not null and closed_at < now() - interval '2 years';
  if cardinality(old_chats) = 0 then return; end if;

  perform set_config('vikidemy.chat_purge', 'on', true);
  return query
    select m.attachment_path from public.messages m
    where m.conversation_id = any (old_chats) and m.attachment_path is not null;
  delete from public.chat_reports where conversation_id = any (old_chats);
  delete from public.messages where conversation_id = any (old_chats);
  delete from public.conversations where id = any (old_chats);
  perform set_config('vikidemy.chat_purge', 'off', true);
end;
$$;

revoke execute on function public.purge_closed_chats() from public, anon, authenticated;
