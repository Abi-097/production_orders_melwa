-- =====================================================================
-- Production App — Supabase schema
-- Run this whole file once in Supabase Dashboard → SQL Editor → Run.
-- It is safe to re-run (idempotent).
--
-- Security model:
--   * The app only has the publishable (anon) key.
--   * All tables have RLS enabled with NO policies and no grants to
--     anon/authenticated, so they cannot be read or written directly.
--   * All access goes through the SECURITY DEFINER functions below, which
--     validate a session token and the user's per-form permission.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables
create table if not exists public.app_users (
  id            uuid primary key default gen_random_uuid(),
  username      text not null,
  password_hash text not null,
  full_name     text,
  is_super      boolean not null default false,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists app_users_username_uq on public.app_users (lower(username));

-- One row per (user, form). No row = no access to that form.
create table if not exists public.app_user_permissions (
  user_id   uuid not null references public.app_users(id) on delete cascade,
  form_type text not null check (form_type in ('production_order', 'slitting_order')),
  access    text not null check (access in ('read', 'write')),
  primary key (user_id, form_type)
);

create table if not exists public.app_sessions (
  token_hash text primary key,
  user_id    uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);

create table if not exists public.production_orders (
  id                 uuid primary key default gen_random_uuid(),
  report_no          bigint generated always as identity,
  report_date        date,
  production_line    text,
  shift              text,
  product            text,
  operator           text,
  size               text,
  total_downtime_min integer not null default 0,
  data               jsonb not null default '{}'::jsonb,   -- full form payload
  created_by         uuid references public.app_users(id) on delete set null,
  created_by_name    text,
  created_at         timestamptz not null default now(),
  updated_by         uuid references public.app_users(id) on delete set null,
  updated_by_name    text,
  updated_at         timestamptz not null default now()
);
create index if not exists production_orders_date_idx on public.production_orders (report_date desc);

-- Lock tables down: only the functions below may touch them.
alter table public.app_users            enable row level security;
alter table public.app_user_permissions enable row level security;
alter table public.app_sessions         enable row level security;
alter table public.production_orders    enable row level security;
revoke all on public.app_users, public.app_user_permissions, public.app_sessions, public.production_orders
  from anon, authenticated;

-- ---------------------------------------------------------------- seed
-- SUPERUSER / 1234  (change it after first login via "Account")
insert into public.app_users (username, password_hash, full_name, is_super)
select 'SUPERUSER', extensions.crypt('1234', extensions.gen_salt('bf')), 'Super User', true
where not exists (select 1 from public.app_users where lower(username) = 'superuser');

-- ---------------------------------------------------------------- helpers (internal)
create or replace function public._hash_token(p_token text)
returns text language sql immutable
set search_path = public, extensions
as $$ select encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') $$;

-- Returns the active user for a session token, or raises.
create or replace function public._session_user(p_token text)
returns public.app_users
language plpgsql security definer
set search_path = public, extensions
as $$
declare u public.app_users;
begin
  select au.* into u
  from public.app_sessions s
  join public.app_users au on au.id = s.user_id
  where s.token_hash = public._hash_token(p_token)
    and s.expires_at > now()
    and au.is_active;
  if u.id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  return u;
end $$;

-- 'write' | 'read' | null
create or replace function public._form_access(p_user public.app_users, p_form text)
returns text
language sql stable security definer
set search_path = public
as $$
  select case when p_user.is_super then 'write'
              else (select access from public.app_user_permissions
                    where user_id = p_user.id and form_type = p_form) end
$$;

create or replace function public._require_access(p_token text, p_form text, p_need text)
returns public.app_users
language plpgsql security definer
set search_path = public
as $$
declare u public.app_users; a text;
begin
  u := public._session_user(p_token);
  a := public._form_access(u, p_form);
  if a is null or (p_need = 'write' and a <> 'write') then
    raise exception 'FORBIDDEN';
  end if;
  return u;
end $$;

create or replace function public._require_super(p_token text)
returns public.app_users
language plpgsql security definer
set search_path = public
as $$
declare u public.app_users;
begin
  u := public._session_user(p_token);
  if not u.is_super then raise exception 'FORBIDDEN'; end if;
  return u;
end $$;

create or replace function public._user_json(p_user public.app_users)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', p_user.id,
    'username', p_user.username,
    'full_name', p_user.full_name,
    'is_super', p_user.is_super,
    'is_active', p_user.is_active,
    'created_at', p_user.created_at,
    'permissions', jsonb_build_object(
      'production_order', public._form_access(p_user, 'production_order'),
      'slitting_order',   public._form_access(p_user, 'slitting_order')
    )
  )
$$;

-- ---------------------------------------------------------------- auth API
create or replace function public.app_login(p_username text, p_password text)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
declare u public.app_users; tok text;
begin
  select * into u from public.app_users
  where lower(username) = lower(trim(p_username)) and is_active;
  if u.id is null or u.password_hash <> extensions.crypt(p_password, u.password_hash) then
    raise exception 'INVALID_CREDENTIALS';
  end if;
  delete from public.app_sessions where expires_at < now();
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.app_sessions (token_hash, user_id) values (public._hash_token(tok), u.id);
  return jsonb_build_object('token', tok, 'user', public._user_json(u));
end $$;

create or replace function public.app_logout(p_token text)
returns void
language sql security definer
set search_path = public
as $$ delete from public.app_sessions where token_hash = public._hash_token(p_token) $$;

create or replace function public.app_me(p_token text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
begin
  return public._user_json(public._session_user(p_token));
end $$;

create or replace function public.app_change_password(p_token text, p_old text, p_new text)
returns void
language plpgsql security definer
set search_path = public, extensions
as $$
declare u public.app_users;
begin
  u := public._session_user(p_token);
  if u.password_hash <> extensions.crypt(p_old, u.password_hash) then
    raise exception 'INVALID_CREDENTIALS';
  end if;
  if length(coalesce(p_new, '')) < 4 then raise exception 'PASSWORD_TOO_SHORT'; end if;
  update public.app_users
     set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf')), updated_at = now()
   where id = u.id;
end $$;

-- ---------------------------------------------------------------- production orders API
create or replace function public.po_list(p_token text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
begin
  perform public._require_access(p_token, 'production_order', 'read');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', id, 'report_no', report_no, 'report_date', report_date,
      'production_line', production_line, 'shift', shift, 'product', product,
      'operator', operator, 'size', size, 'total_downtime_min', total_downtime_min,
      'created_by_name', created_by_name, 'created_at', created_at,
      'updated_by_name', updated_by_name, 'updated_at', updated_at
    ) order by report_date desc nulls last, created_at desc)
    from public.production_orders
  ), '[]'::jsonb);
end $$;

create or replace function public.po_get(p_token text, p_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare r public.production_orders;
begin
  perform public._require_access(p_token, 'production_order', 'read');
  select * into r from public.production_orders where id = p_id;
  if r.id is null then raise exception 'NOT_FOUND'; end if;
  return to_jsonb(r);
end $$;

create or replace function public.po_save(p_token text, p_id uuid, p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare u public.app_users; r public.production_orders;
begin
  u := public._require_access(p_token, 'production_order', 'write');
  if p_id is null then
    insert into public.production_orders
      (report_date, production_line, shift, product, operator, size, total_downtime_min, data,
       created_by, created_by_name, updated_by, updated_by_name)
    values
      (nullif(p_data->>'date', '')::date, p_data->>'productionLine', p_data->>'shift',
       p_data->>'product', p_data->>'operator', p_data->>'size',
       coalesce((p_data->>'totalDowntimeMin')::int, 0), p_data,
       u.id, u.username, u.id, u.username)
    returning * into r;
  else
    update public.production_orders set
      report_date = nullif(p_data->>'date', '')::date,
      production_line = p_data->>'productionLine',
      shift = p_data->>'shift',
      product = p_data->>'product',
      operator = p_data->>'operator',
      size = p_data->>'size',
      total_downtime_min = coalesce((p_data->>'totalDowntimeMin')::int, 0),
      data = p_data,
      updated_by = u.id, updated_by_name = u.username, updated_at = now()
    where id = p_id
    returning * into r;
    if r.id is null then raise exception 'NOT_FOUND'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'report_no', r.report_no);
end $$;

create or replace function public.po_delete(p_token text, p_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  perform public._require_access(p_token, 'production_order', 'write');
  delete from public.production_orders where id = p_id;
end $$;

-- ---------------------------------------------------------------- user admin API (super user only)
create or replace function public.admin_list_users(p_token text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
begin
  perform public._require_super(p_token);
  return coalesce((
    select jsonb_agg(public._user_json(u) order by u.is_super desc, lower(u.username))
    from public.app_users u
  ), '[]'::jsonb);
end $$;

-- p_id null = create. p_password null/empty on update = keep current.
-- p_permissions: {"production_order": "read"|"write"|null, "slitting_order": ...}
create or replace function public.admin_save_user(
  p_token text, p_id uuid, p_username text, p_password text, p_full_name text,
  p_is_super boolean, p_is_active boolean, p_permissions jsonb)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
declare me public.app_users; u public.app_users; f text; a text;
begin
  me := public._require_super(p_token);
  if coalesce(trim(p_username), '') = '' then raise exception 'USERNAME_REQUIRED'; end if;
  if exists (select 1 from public.app_users
             where lower(username) = lower(trim(p_username)) and id is distinct from p_id) then
    raise exception 'USERNAME_TAKEN';
  end if;

  if p_id is null then
    if length(coalesce(p_password, '')) < 4 then raise exception 'PASSWORD_TOO_SHORT'; end if;
    insert into public.app_users (username, password_hash, full_name, is_super, is_active)
    values (upper(trim(p_username)), extensions.crypt(p_password, extensions.gen_salt('bf')),
            nullif(trim(p_full_name), ''), coalesce(p_is_super, false), coalesce(p_is_active, true))
    returning * into u;
  else
    if p_id = me.id and (not coalesce(p_is_super, true) or not coalesce(p_is_active, true)) then
      raise exception 'CANNOT_DEMOTE_SELF';
    end if;
    if coalesce(p_password, '') <> '' and length(p_password) < 4 then
      raise exception 'PASSWORD_TOO_SHORT';
    end if;
    update public.app_users set
      username  = upper(trim(p_username)),
      full_name = nullif(trim(p_full_name), ''),
      is_super  = coalesce(p_is_super, false),
      is_active = coalesce(p_is_active, true),
      password_hash = case when coalesce(p_password, '') <> ''
                           then extensions.crypt(p_password, extensions.gen_salt('bf'))
                           else password_hash end,
      updated_at = now()
    where id = p_id
    returning * into u;
    if u.id is null then raise exception 'NOT_FOUND'; end if;
    -- deactivated users lose their sessions immediately
    if not u.is_active then delete from public.app_sessions where user_id = u.id; end if;
  end if;

  delete from public.app_user_permissions where user_id = u.id;
  foreach f in array array['production_order', 'slitting_order'] loop
    a := p_permissions->>f;
    if a in ('read', 'write') then
      insert into public.app_user_permissions (user_id, form_type, access) values (u.id, f, a);
    end if;
  end loop;

  return public._user_json(u);
end $$;

create or replace function public.admin_delete_user(p_token text, p_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare me public.app_users;
begin
  me := public._require_super(p_token);
  if p_id = me.id then raise exception 'CANNOT_DELETE_SELF'; end if;
  delete from public.app_users where id = p_id;
end $$;

-- ---------------------------------------------------------------- grants
-- Internal helpers: not callable from the API.
revoke execute on function
  public._hash_token(text),
  public._session_user(text),
  public._form_access(public.app_users, text),
  public._require_access(text, text, text),
  public._require_super(text),
  public._user_json(public.app_users)
from public, anon, authenticated;

-- Public API (each function checks the session token itself).
grant execute on function
  public.app_login(text, text),
  public.app_logout(text),
  public.app_me(text),
  public.app_change_password(text, text, text),
  public.po_list(text),
  public.po_get(text, uuid),
  public.po_save(text, uuid, jsonb),
  public.po_delete(text, uuid),
  public.admin_list_users(text),
  public.admin_save_user(text, uuid, text, text, text, boolean, boolean, jsonb),
  public.admin_delete_user(text, uuid)
to anon, authenticated;

notify pgrst, 'reload schema';
