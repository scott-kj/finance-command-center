-- Run with `supabase test db`. Synthetic fixtures and extension changes roll back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
values
  ('11111111-1111-4111-8111-111111111111','finance-test-a@example.test',now(),'{"provider":"google","providers":["google"]}'),
  ('22222222-2222-4222-8222-222222222222','finance-test-b@example.test',now(),'{"provider":"google","providers":["google"]}'),
  ('33333333-3333-4333-8333-333333333333','finance-test-c@example.test',now(),'{"provider":"google","providers":["google"]}');
insert into auth.sessions(id,user_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','33333333-3333-4333-8333-333333333333');
insert into private.beta_allowlist(email) values ('finance-test-a@example.test'),('finance-test-b@example.test');

select ok(not has_table_privilege('anon','public.finance_workspaces','SELECT'), 'anonymous has no financial read grant');
select ok(not has_table_privilege('authenticated','public.finance_workspaces','INSERT'), 'clients cannot insert around validation');
select ok(not has_table_privilege('authenticated','public.finance_workspaces','UPDATE'), 'clients cannot bypass compare-and-swap');
select ok(not has_table_privilege('authenticated','public.finance_workspaces','DELETE'), 'account deletion goes through verified endpoint');
select ok(not has_function_privilege('anon','public.save_finance_workspace(uuid,uuid,bigint,integer,jsonb)','EXECUTE'), 'anonymous cannot execute save RPC');
select ok(not has_function_privilege('authenticated','public.save_finance_workspace(uuid,uuid,bigint,integer,jsonb)','EXECUTE'), 'signed-in clients cannot execute save RPC');
select ok(not has_function_privilege('authenticated','private.save_finance_workspace(uuid,uuid,bigint,integer,jsonb)','EXECUTE'), 'private save helper has no bypass');
select ok(not has_function_privilege('authenticated','public.finance_actor_status(uuid,uuid,boolean)','EXECUTE'), 'clients cannot enumerate another identity');
select ok(not has_table_privilege('authenticated','private.beta_allowlist','SELECT'), 'invitation emails are private');

set local role anon;
select throws_ok($$select * from public.finance_workspaces$$, '42501', null, 'anonymous financial query is denied');
select throws_ok($$select public.save_finance_workspace('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0,1,'{}')$$, '42501', null, 'anonymous RPC bypass is denied');
reset role;

select is(private.before_user_created('{"user":{"email":"FINANCE-TEST-A@example.test","app_metadata":{"provider":"google"}}}'::jsonb), '{}'::jsonb, 'invited Google email accepts normalized case');
select is(private.before_user_created('{"user":{"email":"finance-test-c@example.test","app_metadata":{"provider":"google"}}}'::jsonb)->'error'->>'http_code', '403', 'uninvited signup rejected');
select is(private.before_user_created('{"user":{"email":"finance-test-a@example.test","app_metadata":{"provider":"email"}}}'::jsonb)->'error'->>'http_code', '403', 'non-Google signup rejected');

set local role service_role;
select is(public.save_finance_workspace('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0,1,
  '{"properties":[],"rentalFees":[],"assets":[],"transactions":[],"insurancePolicies":[],"taxDeductions":[],"milestones":[],"holdings":[],"userSettings":{}}')->>'code', 'OK', 'first save is atomic creation at revision one');
select is(public.save_finance_workspace('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',0,1,
  '{"properties":[],"rentalFees":[],"assets":[],"transactions":[],"insurancePolicies":[],"taxDeductions":[],"milestones":[],"holdings":[],"userSettings":{}}')->>'code', 'OK', 'another user independently has revision one');
select is(public.save_finance_workspace('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0,1,
  '{"properties":[],"rentalFees":[],"assets":[],"transactions":[],"insurancePolicies":[],"taxDeductions":[],"milestones":[],"holdings":[],"userSettings":{}}')->>'code', 'CONFLICT', 'stale first-save revision cannot overwrite');
select is(public.save_finance_workspace('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',1,1,'{}')->>'code', 'UNAUTHORIZED', 'session cannot be paired with a different owner');
select is(public.save_finance_workspace('33333333-3333-4333-8333-333333333333','cccccccc-cccc-4ccc-8ccc-cccccccccccc',0,1,'{}')->>'code', 'FORBIDDEN', 'uninvited identity cannot save through service path');
select is(public.save_finance_workspace('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,2,'{}')->>'code', 'VALIDATION_ERROR', 'unknown workspace schema refused');
select is(public.save_finance_workspace('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,1,jsonb_build_object('oversized',repeat('x',1048576)))->>'code', 'PAYLOAD_TOO_LARGE', 'database independently bounds JSON payload');
reset role;

select set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated","session_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"}',true);
set local role authenticated;
select is(public.beta_access()->>'allowed', 'true', 'valid invited session can start workspace');
select is((select count(*) from public.finance_workspaces), 1::bigint, 'RLS returns only the owner row');
select is((select count(*) from public.finance_workspaces where user_id='22222222-2222-4222-8222-222222222222'), 0::bigint, 'explicit cross-user read has no results');
select throws_ok($$select public.save_finance_workspace('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,1,'{}')$$, '42501', null, 'direct client save execution denied');
select throws_ok($$update public.finance_workspaces set revision=100$$, '42501', null, 'direct client updates denied');
reset role;

update private.beta_allowlist set active=false where email='finance-test-a@example.test';
set local role authenticated;
select is(public.beta_access()->>'allowed', 'false', 'revoked invitation blocks existing session');
select is((select count(*) from public.finance_workspaces), 0::bigint, 'revoked invitation blocks previously readable data');
reset role;
select is(public.finance_actor_status('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false), 'OK', 'revoked member may still delete own account');

update private.beta_allowlist set active=true where email='finance-test-a@example.test';
delete from auth.sessions where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select is(public.beta_access()->>'allowed', 'false', 'unexpired JWT loses access after session revocation');
select is((select count(*) from public.finance_workspaces), 0::bigint, 'revoked session cannot read a workspace');
reset role;

-- Sustained attempts, including conflicts, cannot bypass the per-user limiter.
do $$
begin
  for attempt in 1..30 loop
    perform public.save_finance_workspace('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',1,1,
      '{"properties":[],"rentalFees":[],"assets":[],"transactions":[],"insurancePolicies":[],"taxDeductions":[],"milestones":[],"holdings":[],"userSettings":{}}');
  end loop;
end;
$$;
select is(public.save_finance_workspace('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',2,1,
  '{"properties":[],"rentalFees":[],"assets":[],"transactions":[],"insurancePolicies":[],"taxDeductions":[],"milestones":[],"holdings":[],"userSettings":{}}')->>'code', 'RATE_LIMITED', 'save bursts are bounded per user');

delete from auth.users where id='11111111-1111-4111-8111-111111111111';
select is((select count(*) from public.finance_workspaces where user_id='11111111-1111-4111-8111-111111111111'), 0::bigint, 'account deletion cascades financial data');
select is((select count(*) from private.beta_allowlist where email='finance-test-a@example.test'), 0::bigint, 'account deletion removes invitation');
select is((select count(*) from public.finance_workspaces where user_id='22222222-2222-4222-8222-222222222222'), 1::bigint, 'another account survives deletion');
select * from finish();
rollback;
