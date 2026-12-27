-- Access checks for the teacher's Students page (migration 20261227200332_teacher_students).
-- Run the whole file in the Supabase SQL editor (or the MCP execute_sql tool). It creates throwaway
-- accounts, checks what each one can see, then raises an exception on purpose so everything is
-- rolled back. Read the RESULTS in the error message; every line should match the expected value.
--
-- Expected:
--   A sees own paying student: 1          A sees request-only person: 0
--   A payers: 1                            A payers include request-only: 0
--   A reads own notes: 1                   A note on request-only person: refused
--   A notes via connected app: 0           B sees A's student: 0
--   B payers: 0                            B reads A's notes: 0
--   B note on A's student: refused         B updates A's note rows: 0
--   Parent reads notes about their child: 0
--   Parent still sees own child: 1

do $$
declare
  ta uuid := '0e1e0000-0000-4000-8000-00000000000a';
  tb uuid := '0e1e0000-0000-4000-8000-00000000000b';
  lp uuid := '0e1e0000-0000-4000-8000-00000000000c';
  lr uuid := '0e1e0000-0000-4000-8000-00000000000d';
  kid uuid; req uuid; n int; out text := '';
  claims_a text; claims_b text; claims_p text; claims_a_app text;
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, raw_app_meta_data, created_at, updated_at) values
    (ta, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@example.invalid', '{}', '{}', now(), now()),
    (tb, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@example.invalid', '{}', '{}', now(), now()),
    (lp, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-p@example.invalid', '{"account_type":"learner","full_name":"Test Parent","student_first_name":"Kid","student_is_self":false}', '{}', now(), now()),
    (lr, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-r@example.invalid', '{"account_type":"learner","full_name":"Req Person","student_first_name":"Req","student_is_self":true}', '{}', now(), now());
  select id into kid from public.students where learner_id = lp;
  select id into req from public.students where learner_id = lr;
  if kid is null or req is null then raise exception 'setup failed: students not created'; end if;

  -- Kid has paid teacher A. Req only sent a class request (and has an unfinished payment).
  insert into public.payments (reference, learner_id, student_id, teacher_id, student_name, payer_name, payer_email, credits, discount_percent,
    amount_kobo, paystack_fee_kobo, vikidemy_fee_kobo, teacher_share_kobo, paystack_subaccount_code, paystack_mode, status, paid_at, subjects)
  values ('VKT-rlstest-1', lp, kid, ta, 'Kid', 'Test Parent', 'rls-p@example.invalid', 4, 0, 400000, 0, 0, 400000, 'ACCT_test', 'test', 'success', now(), '{Maths}'),
         ('VKT-rlstest-2', lr, req, ta, 'Req', 'Req Person', 'rls-r@example.invalid', 4, 0, 400000, 0, 0, 400000, 'ACCT_test', 'test', 'pending', null, '{Maths}');
  insert into public.class_requests (teacher_id, name, email, consent_at) values (ta, 'Req Person', 'rls-r@example.invalid', now());
  insert into public.teacher_student_notes (teacher_id, student_id, body) values (ta, kid, 'private note');

  claims_a := json_build_object('sub', ta, 'role', 'authenticated')::text;
  claims_b := json_build_object('sub', tb, 'role', 'authenticated')::text;
  claims_p := json_build_object('sub', lp, 'role', 'authenticated')::text;
  claims_a_app := json_build_object('sub', ta, 'role', 'authenticated', 'client_id', 'some-oauth-client')::text;

  set local role authenticated;

  perform set_config('request.jwt.claims', claims_a, true);
  select count(*) into n from public.students where id = kid;            out := out || 'A sees own paying student: ' || n || E'\n';
  select count(*) into n from public.students where id = req;            out := out || 'A sees request-only person: ' || n || E'\n';
  select count(*) into n from public.teacher_student_payers();           out := out || 'A payers: ' || n || E'\n';
  select count(*) into n from public.teacher_student_payers() where id = lr; out := out || 'A payers include request-only: ' || n || E'\n';
  select count(*) into n from public.teacher_student_notes;              out := out || 'A reads own notes: ' || n || E'\n';
  begin
    insert into public.teacher_student_notes (teacher_id, student_id, body) values (ta, req, 'x');
    out := out || 'A note on request-only person: ALLOWED (bad)' || E'\n';
  exception when insufficient_privilege or check_violation then out := out || 'A note on request-only person: refused' || E'\n';
  end;

  -- A token from a connected app (Claude, ChatGPT) carries a client_id claim and can't read notes.
  perform set_config('request.jwt.claims', claims_a_app, true);
  select count(*) into n from public.teacher_student_notes;              out := out || 'A notes via connected app: ' || n || E'\n';

  perform set_config('request.jwt.claims', claims_b, true);
  select count(*) into n from public.students where id = kid;            out := out || 'B sees A''s student: ' || n || E'\n';
  select count(*) into n from public.teacher_student_payers();           out := out || 'B payers: ' || n || E'\n';
  select count(*) into n from public.teacher_student_notes;              out := out || 'B reads A''s notes: ' || n || E'\n';
  begin
    insert into public.teacher_student_notes (teacher_id, student_id, body) values (tb, kid, 'x');
    out := out || 'B note on A''s student: ALLOWED (bad)' || E'\n';
  exception when insufficient_privilege or check_violation then out := out || 'B note on A''s student: refused' || E'\n';
  end;
  update public.teacher_student_notes set body = 'hijack' where student_id = kid;
  get diagnostics n = row_count; out := out || 'B updates A''s note rows: ' || n || E'\n';

  perform set_config('request.jwt.claims', claims_p, true);
  select count(*) into n from public.teacher_student_notes;              out := out || 'Parent reads notes about their child: ' || n || E'\n';
  select count(*) into n from public.students where id = kid;            out := out || 'Parent still sees own child: ' || n || E'\n';

  reset role;
  raise exception E'RESULTS (rolled back)\n%', out;
end $$;
