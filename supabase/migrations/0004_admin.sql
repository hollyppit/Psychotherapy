-- 관리자 화면. kb_is_owner()(원장 계정 확인)는 지식 창고 저장소의 마이그레이션이 만든다.
-- 이 DB(mantrahome1)는 여러 앱이 로그인 계정을 함께 쓰므로, 센터는 원장만 만들 수 있다.
create extension if not exists pgcrypto with schema extensions;

create or replace function cs_create_center(p_center_name text, p_display_name text, p_credential text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not kb_is_owner() then raise exception 'not_owner'; end if;
  if exists(select 1 from cs_counselors where id = auth.uid()) then raise exception 'already_onboarded'; end if;
  if coalesce(trim(p_center_name), '') = '' or coalesce(trim(p_display_name), '') = '' then
    raise exception 'name_required';
  end if;
  insert into cs_centers(name) values (trim(p_center_name)) returning id into cid;
  insert into cs_counselors(id, center_id, display_name, credential, role)
  values (auth.uid(), cid, trim(p_display_name), nullif(trim(p_credential), ''), 'admin');
  return cid;
end $$;

-- 관리자 비밀번호(한 개). 해시만 저장하고 직접 접근은 막는다.
-- 화면 잠금이다. 자료 자체는 원장 계정(RLS)이 지킨다.
create table kb_admin_gate (
  id boolean primary key default true check (id),
  hash text not null,
  updated_at timestamptz not null default now()
);
alter table kb_admin_gate enable row level security;
revoke all on kb_admin_gate from anon, authenticated;

create function kb_admin_has_password() returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not kb_is_owner() then raise exception 'not_owner'; end if;
  return exists(select 1 from kb_admin_gate);
end $$;

-- 처음 한 번은 그냥 정하고, 그 뒤에는 현재 비밀번호가 있어야 바꾼다.
create function kb_admin_set_password(p_new text, p_old text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare cur text;
begin
  if not kb_is_owner() then raise exception 'not_owner'; end if;
  if length(coalesce(p_new, '')) < 4 then raise exception 'password_too_short'; end if;
  select hash into cur from kb_admin_gate;
  if cur is not null and crypt(coalesce(p_old, ''), cur) <> cur then raise exception 'wrong_password'; end if;
  insert into kb_admin_gate(id, hash) values (true, crypt(p_new, gen_salt('bf')))
  on conflict (id) do update set hash = excluded.hash, updated_at = now();
end $$;

create function kb_admin_unlock(p_password text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not kb_is_owner() then raise exception 'not_owner'; end if;
  return exists(select 1 from kb_admin_gate where hash = crypt(coalesce(p_password, ''), hash));
end $$;

revoke execute on function kb_admin_has_password(), kb_admin_set_password(text, text), kb_admin_unlock(text) from public, anon;
grant execute on function kb_admin_has_password(), kb_admin_set_password(text, text), kb_admin_unlock(text) to authenticated;
