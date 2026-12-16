-- 로드맵 1: 센터/상담자 온보딩, 감사 로그 조회, RLS 보완

-- 초대 코드(1회용, 7일). 직접 접근 불가, 아래 함수로만 다룬다.
create table cs_center_invites (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references cs_centers on delete cascade,
  code text not null unique default upper(replace(gen_random_uuid()::text, '-', '')),
  created_by uuid not null references cs_counselors,
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references cs_counselors,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table cs_center_invites enable row level security;

create function cs_is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from cs_counselors where id = auth.uid() and role = 'admin') $$;

-- 감사 로그에 센터를 남겨 센터 관리자만 자기 센터 기록을 보게 한다.
alter table cs_audit_log add column center_id uuid;

create or replace function cs_log_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into cs_audit_log(actor, table_name, row_id, action, center_id)
  values (auth.uid(), tg_table_name, coalesce(new.id, old.id), tg_op,
          coalesce((to_jsonb(new) ->> 'center_id')::uuid, (to_jsonb(old) ->> 'center_id')::uuid, cs_my_center()));
  return coalesce(new, old);
end $$;

create trigger audit_counselors after insert or update or delete on cs_counselors for each row execute function cs_log_change();
create trigger audit_invites after insert or update or delete on cs_center_invites for each row execute function cs_log_change();

create policy audit_admin_read on cs_audit_log for select using (center_id = cs_my_center() and cs_is_admin());

-- 새 센터를 만들면 만든 사람이 관리자
create function cs_create_center(p_center_name text, p_display_name text, p_credential text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists(select 1 from cs_counselors where id = auth.uid()) then raise exception 'already_onboarded'; end if;
  if coalesce(trim(p_center_name), '') = '' or coalesce(trim(p_display_name), '') = '' then
    raise exception 'name_required';
  end if;
  insert into cs_centers(name) values (trim(p_center_name)) returning id into cid;
  insert into cs_counselors(id, center_id, display_name, credential, role)
  values (auth.uid(), cid, trim(p_display_name), nullif(trim(p_credential), ''), 'admin');
  return cid;
end $$;

create function cs_create_invite() returns table(code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not cs_is_admin() then raise exception 'admin_only'; end if;
  return query
    insert into cs_center_invites as i (center_id, created_by) values (cs_my_center(), auth.uid())
    returning i.code, i.expires_at;
end $$;

create function cs_join_center(p_code text, p_display_name text, p_credential text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv cs_center_invites;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if exists(select 1 from cs_counselors where id = auth.uid()) then raise exception 'already_onboarded'; end if;
  if coalesce(trim(p_display_name), '') = '' then raise exception 'name_required'; end if;
  -- for update: 같은 코드를 동시에 두 명이 쓰지 못하게 잠금
  select * into inv from cs_center_invites i
   where i.code = upper(trim(p_code)) and i.used_at is null and i.expires_at > now()
   for update;
  if not found then raise exception 'invalid_invite'; end if;
  insert into cs_counselors(id, center_id, display_name, credential)
  values (auth.uid(), inv.center_id, trim(p_display_name), nullif(trim(p_credential), ''));
  update cs_center_invites set used_by = auth.uid(), used_at = now() where id = inv.id;
  return inv.center_id;
end $$;

revoke execute on function cs_create_center(text, text, text), cs_create_invite(), cs_join_center(text, text, text) from public, anon;
grant execute on function cs_create_center(text, text, text), cs_create_invite(), cs_join_center(text, text, text) to authenticated;

-- 보완: 기존 safety_all 은 다른 센터의 회기에도 안전평가를 넣을 수 있었다.
drop policy safety_all on cs_safety_assessments;
create policy safety_all on cs_safety_assessments for all
  using (exists(select 1 from cs_sessions s join cs_clients c on c.id = s.client_id where s.id = session_id and c.center_id = cs_my_center()))
  with check (created_by = auth.uid() and exists(
    select 1 from cs_sessions s join cs_clients c on c.id = s.client_id where s.id = session_id and c.center_id = cs_my_center()));

-- Data API 권한을 명시 (행 접근은 RLS 가 통제)
revoke all on cs_center_invites, cs_audit_log from anon, authenticated;
grant select on cs_audit_log to authenticated;
grant select on cs_centers, cs_counselors to authenticated;
grant select, insert, update, delete on cs_clients, cs_consents, cs_sessions, cs_assessments, cs_safety_assessments, cs_formulations to authenticated;
