-- Chat outside class (see README "chat between teachers and students").
-- One chat per student and teacher. Only the teacher and the student send; the paying parent reads.
-- Messages can never be edited or deleted, by anyone (enforced here, not only in the app).
-- Chats are kept when an account is deleted: names are kept on the chat, and links to deleted
-- accounts become empty instead of deleting messages.

-- Message emails: on by default for teachers, adult learners and children; off by default for parents.
alter table public.teachers add column email_messages boolean not null default true;
alter table public.learners add column email_messages boolean not null default true;
alter table public.learners add column email_child_messages boolean not null default false;
alter table public.students add column email_messages boolean not null default true;

comment on column public.learners.email_messages is 'Adult learners: email me when my teacher sends a message.';
comment on column public.learners.email_child_messages is 'Parents: email me when my child gets a message (off by default).';
comment on column public.students.email_messages is 'A child with their own sign-in: message emails (only sent if they have a real email).';

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid references public.teachers (id) on delete set null,
  student_id uuid references public.students (id) on delete set null,
  -- Kept so a chat still reads properly after an account is deleted.
  teacher_name text not null default '',
  student_name text not null default '',
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (teacher_id, student_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete restrict,
  -- No foreign key: a deleted account must not change or remove its messages.
  sender_user_id uuid,
  sender_role text not null check (sender_role in ('teacher', 'learner', 'system')),
  body text not null default '' check (char_length(body) <= 2000),
  attachment_path text,
  attachment_name text check (char_length(attachment_name) <= 200),
  attachment_type text check (attachment_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf')),
  attachment_size integer check (attachment_size between 1 and 10485760),
  -- Class events (system lines), shown in each reader's own time zone.
  event text check (event in ('booked', 'moved', 'cancelled')),
  event_starts_at timestamptz,
  created_at timestamptz not null default now(),
  check (sender_role = 'system' or sender_user_id is not null),
  check (sender_role <> 'system' or event is not null),
  check (sender_role = 'system' or body <> '' or attachment_path is not null),
  check ((attachment_path is null) = (attachment_type is null))
);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index messages_sender_created_idx on public.messages (sender_user_id, created_at desc);

create table public.message_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table public.message_emails (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null,
  last_sent_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete restrict,
  reporter_user_id uuid,
  reporter_role text not null check (reporter_role in ('teacher', 'learner', 'parent')),
  reason text not null check (reason in ('unkind', 'off_platform', 'other')),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create index chat_reports_open_idx on public.chat_reports (created_at desc) where status = 'open';

-- Nobody edits or deletes a message: not the sender, not the server, not an admin.
create or replace function public.messages_are_permanent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Messages can''t be edited or deleted' using errcode = '42501';
end;
$$;

create trigger messages_no_update before update on public.messages
  for each row execute function public.messages_are_permanent();
create trigger messages_no_delete before delete on public.messages
  for each row execute function public.messages_are_permanent();
-- TRUNCATE skips row triggers, so block it too.
create trigger messages_no_truncate before truncate on public.messages
  for each statement execute function public.messages_are_permanent();

revoke execute on function public.messages_are_permanent() from public, anon, authenticated;

-- Who the user is in a chat: 'teacher', 'learner' (the student: an adult learner or a child with their
-- own sign-in), 'parent' (reads only), or null.
create or replace function public.chat_role(p_conversation uuid, p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.teacher_id = p_user then 'teacher'
    when s.user_id = p_user then 'learner'
    when s.learner_id = p_user and s.is_self then 'learner'
    when s.learner_id = p_user then 'parent'
  end
  from public.conversations c
  left join public.students s on s.id = c.student_id
  where c.id = p_conversation;
$$;

revoke execute on function public.chat_role(uuid, uuid) from public, anon;
grant execute on function public.chat_role(uuid, uuid) to authenticated;

-- A chat exists once the learner counts as the teacher's student: at least one successful payment.
-- Server only. Returns the chat (new or existing), or null if they aren't the teacher's student.
create or replace function public.ensure_conversation(p_teacher uuid, p_student uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
begin
  select id into conv from public.conversations where teacher_id = p_teacher and student_id = p_student;
  if conv is not null then return conv; end if;
  if not exists (
    select 1 from public.payments p
    where p.teacher_id = p_teacher and p.student_id = p_student and p.status = 'success'
  ) then
    return null;
  end if;
  insert into public.conversations (teacher_id, student_id, teacher_name, student_name)
  select p_teacher, p_student, coalesce(t.full_name, ''), trim(s.first_name || ' ' || coalesce(s.last_name, ''))
  from public.teachers t, public.students s
  where t.id = p_teacher and s.id = p_student
  on conflict (teacher_id, student_id) do nothing
  returning id into conv;
  if conv is null then
    select id into conv from public.conversations where teacher_id = p_teacher and student_id = p_student;
  end if;
  return conv;
end;
$$;

revoke execute on function public.ensure_conversation(uuid, uuid) from public, anon, authenticated;

-- Keep the chat list in order (newest message first).
create or replace function public.messages_touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end;
$$;

create trigger messages_touch_conversation after insert on public.messages
  for each row execute function public.messages_touch_conversation();

revoke execute on function public.messages_touch_conversation() from public, anon, authenticated;

-- Class events become short lines in the chat: booked, moved, cancelled.
create or replace function public.bookings_chat_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  conv uuid;
  ev text;
begin
  if tg_op = 'INSERT' and new.status = 'booked' then
    ev := 'booked';
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    ev := 'cancelled';
  elsif tg_op = 'UPDATE' and new.status = 'booked' and new.starts_at is distinct from old.starts_at then
    ev := 'moved';
  else
    return new;
  end if;
  -- A chat line must never stop a booking from being saved.
  begin
    conv := public.ensure_conversation(new.teacher_id, new.student_id);
    if conv is not null then
      insert into public.messages (conversation_id, sender_role, event, event_starts_at)
      values (conv, 'system', ev, new.starts_at);
    end if;
  exception when others then
    raise warning 'bookings_chat_events: %', sqlerrm;
  end;
  return new;
end;
$$;

create trigger bookings_chat_events after insert or update of status, starts_at on public.bookings
  for each row execute function public.bookings_chat_events();

revoke execute on function public.bookings_chat_events() from public, anon, authenticated;

-- Row level security. Everyone reads only the chats they belong to. Nobody writes directly:
-- sending, reading markers and reports go through the server, which checks who is asking.
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
alter table public.message_emails enable row level security;
alter table public.chat_reports enable row level security;

create policy "Chat members read their chats"
  on public.conversations for select to authenticated
  using (public.chat_role(id, (select auth.uid())) is not null);

create policy "Chat members read messages"
  on public.messages for select to authenticated
  using (public.chat_role(conversation_id, (select auth.uid())) is not null);

create policy "People read their own read markers"
  on public.message_reads for select to authenticated
  using (user_id = (select auth.uid()));

-- No insert, update or delete policies, and no write grants for signed-in users.
revoke insert, update, delete, truncate on public.conversations, public.messages, public.message_reads, public.message_emails, public.chat_reports from anon, authenticated;
revoke select on public.message_emails, public.chat_reports from anon, authenticated;
revoke all on public.conversations, public.messages, public.message_reads from anon;

-- Live updates in the browser (Realtime respects the policies above).
alter publication supabase_realtime add table public.messages;

-- Photos and PDFs. Private: read only through short-lived signed links made by the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The new email switches can be changed by their owner (teachers and learners use column grants).
grant select (email_messages) on public.teachers to authenticated;
grant update (email_messages) on public.teachers to authenticated;
grant select (email_messages, email_child_messages) on public.learners to authenticated;
grant update (email_messages, email_child_messages) on public.learners to authenticated;
