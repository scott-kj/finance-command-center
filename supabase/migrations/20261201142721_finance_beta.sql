-- Source for the CLI-generated initial migration. No real invitations are seeded.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role, supabase_auth_admin;

create table private.beta_allowlist (
  email text primary key check (email = lower(btrim(email)) and length(email) between 3 and 320),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table private.beta_allowlist enable row level security;
revoke all on private.beta_allowlist from public, anon, authenticated, service_role;
grant select on private.beta_allowlist to supabase_auth_admin;
create policy auth_hook_reads_invites on private.beta_allowlist
  for select to supabase_auth_admin using (true);

create table public.finance_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null check (schema_version = 1),
  revision bigint not null check (revision > 0 and revision <= 9007199254740991),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1048576),
  updated_at timestamptz not null default now()
);
alter table public.finance_workspaces enable row level security;
revoke all on public.finance_workspaces from public, anon, authenticated;
grant select on public.finance_workspaces to authenticated;
grant select, insert, update, delete on public.finance_workspaces to service_role;

create table private.save_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null check (attempts >= 0)
);
alter table private.save_rate_limits enable row level security;
revoke all on private.save_rate_limits from public, anon, authenticated, service_role;

-- All privileged lookups stay in the non-exposed schema. The caller of this
-- service-only helper must supply the identity verified by Auth, never body IDs.
create function private.finance_actor_status(p_user_id uuid, p_session_id uuid, p_require_beta boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  actor_email text;
begin
  if p_user_id is null or p_session_id is null then return 'UNAUTHORIZED'; end if;
  select lower(btrim(u.email)) into actor_email
  from auth.users u
  join auth.sessions s on s.user_id = u.id and s.id = p_session_id
  where u.id = p_user_id
    and u.deleted_at is null and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until <= now())
    and (s.not_after is null or s.not_after > now())
    and (u.raw_app_meta_data -> 'providers') ? 'google';
  if actor_email is null then return 'UNAUTHORIZED'; end if;
  if p_require_beta and not exists (
    select 1 from private.beta_allowlist b where b.email = actor_email and b.active
  ) then return 'FORBIDDEN'; end if;
  return 'OK';
end;
$$;
revoke all on function private.finance_actor_status(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function private.finance_actor_status(uuid, uuid, boolean) to service_role;

create function private.current_beta_member()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  actor_id uuid := auth.uid();
  session_text text := auth.jwt() ->> 'session_id';
begin
  if actor_id is null or session_text is null
    or session_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then return false; end if;
  return private.finance_actor_status(actor_id, session_text::uuid, true) = 'OK';
end;
$$;
revoke all on function private.current_beta_member() from public, anon;
grant execute on function private.current_beta_member() to authenticated;

create policy owner_reads_active_workspace on public.finance_workspaces
for select to authenticated
using (user_id = (select auth.uid()) and (select private.current_beta_member()));

create function public.beta_access()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('allowed', private.current_beta_member());
$$;
revoke all on function public.beta_access() from public, anon;
grant execute on function public.beta_access() to authenticated;

create function public.finance_actor_status(p_user_id uuid, p_session_id uuid, p_require_beta boolean default true)
returns text language sql volatile security invoker set search_path = '' as $$
  select private.finance_actor_status(p_user_id, p_session_id, p_require_beta);
$$;
revoke all on function public.finance_actor_status(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.finance_actor_status(uuid, uuid, boolean) to service_role;

create function private.save_finance_workspace(
  p_user_id uuid, p_session_id uuid, p_expected_revision bigint, p_schema_version integer, p_data jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor_status text;
  saved public.finance_workspaces%rowtype;
  current_revision bigint := 0;
  request_count integer;
begin
  actor_status := private.finance_actor_status(p_user_id, p_session_id, true);
  if actor_status <> 'OK' then return jsonb_build_object('code', actor_status); end if;
  if p_schema_version is distinct from 1 or p_expected_revision is null
    or p_expected_revision < 0 or p_expected_revision >= 9007199254740991
    or p_data is null or jsonb_typeof(p_data) is distinct from 'object'
  then return jsonb_build_object('code', 'VALIDATION_ERROR'); end if;
  if octet_length(p_data::text) > 1048576 then return jsonb_build_object('code', 'PAYLOAD_TOO_LARGE'); end if;
  -- This boundary is defense in depth; full shared Zod validation runs in the
  -- authenticated Edge endpoint. Client roles cannot execute either save RPC.
  if not (p_data ?& array['properties','rentalFees','assets','transactions','insurancePolicies','taxDeductions','milestones','holdings','userSettings'])
    or (p_data - array['properties','rentalFees','assets','transactions','insurancePolicies','taxDeductions','milestones','holdings','userSettings']) <> '{}'::jsonb
    or jsonb_typeof(p_data->'userSettings') is distinct from 'object'
    or exists (
      select 1 from unnest(array['properties','rentalFees','assets','transactions','insurancePolicies','taxDeductions','milestones','holdings']) as collection(name)
      where jsonb_typeof(p_data->collection.name) is distinct from 'array'
    )
  then return jsonb_build_object('code', 'VALIDATION_ERROR'); end if;

  -- Serializes creation as well as updates. A hash collision only queues writes.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  -- Auth/membership may have changed while waiting for another device's save.
  -- These row locks also order revocation/deletion after an in-flight commit.
  perform 1 from auth.users where id = p_user_id for share;
  if not found then return jsonb_build_object('code', 'UNAUTHORIZED'); end if;
  perform 1 from auth.sessions where id = p_session_id and user_id = p_user_id for share;
  if not found then return jsonb_build_object('code', 'UNAUTHORIZED'); end if;
  perform 1 from private.beta_allowlist b
    join auth.users u on b.email = lower(btrim(u.email))
    where u.id = p_user_id and b.active for share of b;
  if not found then return jsonb_build_object('code', 'FORBIDDEN'); end if;
  actor_status := private.finance_actor_status(p_user_id, p_session_id, true);
  if actor_status <> 'OK' then return jsonb_build_object('code', actor_status); end if;
  insert into private.save_rate_limits(user_id, window_start, attempts)
  values (p_user_id, clock_timestamp(), 1)
  on conflict (user_id) do update set
    window_start = case when private.save_rate_limits.window_start <= clock_timestamp() - interval '1 minute'
      then clock_timestamp() else private.save_rate_limits.window_start end,
    attempts = case when private.save_rate_limits.window_start <= clock_timestamp() - interval '1 minute'
      then 1 else private.save_rate_limits.attempts + 1 end
  returning attempts into request_count;
  if request_count > 30 then return jsonb_build_object('code', 'RATE_LIMITED'); end if;

  select revision into current_revision from public.finance_workspaces where user_id = p_user_id for update;
  current_revision := coalesce(current_revision, 0);
  if current_revision <> p_expected_revision then
    return jsonb_build_object('code', 'CONFLICT', 'current_revision', current_revision);
  end if;
  insert into public.finance_workspaces(user_id, schema_version, revision, data, updated_at)
  values (p_user_id, 1, current_revision + 1, p_data, clock_timestamp())
  on conflict (user_id) do update set
    schema_version = excluded.schema_version, revision = excluded.revision,
    data = excluded.data, updated_at = excluded.updated_at
  returning * into saved;
  return jsonb_build_object('code', 'OK', 'workspace', jsonb_build_object(
    'schema_version', saved.schema_version, 'revision', saved.revision,
    'data', saved.data, 'updated_at', saved.updated_at));
end;
$$;
revoke all on function private.save_finance_workspace(uuid, uuid, bigint, integer, jsonb) from public, anon, authenticated;
grant execute on function private.save_finance_workspace(uuid, uuid, bigint, integer, jsonb) to service_role;

create function public.save_finance_workspace(
  p_user_id uuid, p_session_id uuid, p_expected_revision bigint, p_schema_version integer, p_data jsonb
)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.save_finance_workspace(p_user_id, p_session_id, p_expected_revision, p_schema_version, p_data);
$$;
revoke all on function public.save_finance_workspace(uuid, uuid, bigint, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_finance_workspace(uuid, uuid, bigint, integer, jsonb) to service_role;

-- Configure this Postgres hook in Auth before enabling Google registration.
create function private.before_user_created(event jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
  if event->'user'->'app_metadata'->>'provider' = 'google' and exists (
    select 1 from private.beta_allowlist b
    where b.email = lower(btrim(event->'user'->>'email')) and b.active
  ) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'An invitation is required to join this beta.'));
end;
$$;
revoke all on function private.before_user_created(jsonb) from public, anon, authenticated, service_role;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;

create function private.remove_finance_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.beta_allowlist where email = lower(btrim(old.email));
  return old;
end;
$$;
revoke all on function private.remove_finance_invitation() from public, anon, authenticated, service_role;
create trigger remove_finance_invitation_before_delete
before delete on auth.users for each row execute function private.remove_finance_invitation();

comment on table public.finance_workspaces is 'Private beta finance inputs. Browser reads only; validated Edge service performs revisioned writes.';
comment on table private.beta_allowlist is 'Operator-managed normalized Google emails. No client table permissions.';
