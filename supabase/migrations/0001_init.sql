-- 상담자용 사례개념화 보드: 초기 스키마
-- 원칙: 센터 단위 격리(RLS), 실명 대신 코드명, 동의 없이는 평가 입력 불가, 모든 변경 감사 기록.

create table centers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table counselors (
  id uuid primary key references auth.users on delete cascade,
  center_id uuid not null references centers on delete restrict,
  display_name text not null,
  credential text,               -- 보유 자격 (예: 상담심리사 1급)
  role text not null default 'counselor' check (role in ('counselor','admin')),
  created_at timestamptz not null default now()
);

create table clients (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references centers on delete cascade,
  code text not null,            -- 실명 대신 코드명 (예: C-2026-014)
  assigned_to uuid references counselors,
  birth_year int,
  created_at timestamptz not null default now(),
  unique (center_id, code)
);

create table consents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  kind text not null check (kind in ('personal_info','sensitive_info','assessment')),
  version text not null,         -- 동의서 버전
  agreed_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  recorded_by uuid not null references counselors
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  counselor_id uuid not null references counselors,
  held_on date not null,
  number int not null,
  created_at timestamptz not null default now()
);

-- 척도/SCT/그림/행동관찰/출판사 검사 점수를 하나의 테이블에 type으로 구분
create table assessments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  type text not null check (type in ('phq9','gad7','sct','draw','behavior','external')),
  payload jsonb not null,        -- 문항 응답 / 체크 인덱스 / 외부 검사명·척도·T점수
  total int,
  risk_flag boolean not null default false,
  created_by uuid not null references counselors,
  created_at timestamptz not null default now()
);

create table safety_assessments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  plan text, means text, timing text, protective_factors text,
  action_taken text not null,    -- 연계·보호자 연락 등 조치
  created_by uuid not null references counselors,
  created_at timestamptz not null default now()
);

create table formulations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  body text not null,
  evidence_snapshot jsonb not null, -- 저장 시점의 수렴 매트릭스
  confirmed_by uuid not null references counselors, -- 상담자 최종 판단 서명 (원칙 1)
  created_at timestamptz not null default now()
);

create table audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  table_name text not null,
  row_id uuid,
  action text not null,
  at timestamptz not null default now()
);

-- 현재 사용자 센터
create function my_center() returns uuid language sql stable security definer set search_path = public as
$$ select center_id from counselors where id = auth.uid() $$;

-- 동의 확인: 평가 동의가 유효한 내담자만 평가 입력 가능
create function has_assessment_consent(cid uuid) returns boolean language sql stable as
$$ select exists(select 1 from consents where client_id = cid and kind = 'assessment' and withdrawn_at is null) $$;

alter table centers enable row level security;
alter table counselors enable row level security;
alter table clients enable row level security;
alter table consents enable row level security;
alter table sessions enable row level security;
alter table assessments enable row level security;
alter table safety_assessments enable row level security;
alter table formulations enable row level security;
alter table audit_log enable row level security;

create policy center_read on centers for select using (id = my_center());
create policy counselor_read on counselors for select using (center_id = my_center());
create policy client_all on clients for all using (center_id = my_center()) with check (center_id = my_center());
create policy consent_all on consents for all
  using (exists(select 1 from clients c where c.id = client_id and c.center_id = my_center()))
  with check (exists(select 1 from clients c where c.id = client_id and c.center_id = my_center()));
create policy session_all on sessions for all
  using (exists(select 1 from clients c where c.id = client_id and c.center_id = my_center()))
  with check (exists(select 1 from clients c where c.id = client_id and c.center_id = my_center()));
create policy assess_read on assessments for select
  using (exists(select 1 from sessions s join clients c on c.id = s.client_id where s.id = session_id and c.center_id = my_center()));
create policy assess_insert on assessments for insert with check (
  created_by = auth.uid() and exists(
    select 1 from sessions s join clients c on c.id = s.client_id
    where s.id = session_id and c.center_id = my_center() and has_assessment_consent(c.id)));
create policy safety_all on safety_assessments for all
  using (exists(select 1 from sessions s join clients c on c.id = s.client_id where s.id = session_id and c.center_id = my_center()))
  with check (created_by = auth.uid());
create policy form_read on formulations for select
  using (exists(select 1 from clients c where c.id = client_id and c.center_id = my_center()));
create policy form_insert on formulations for insert with check (confirmed_by = auth.uid()
  and exists(select 1 from clients c where c.id = client_id and c.center_id = my_center()));
-- audit_log: 일반 사용자 조회 불가 (정책 없음 = 거부). 관리자 조회 정책은 단계 1에서 추가.

create function log_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(actor, table_name, row_id, action)
  values (auth.uid(), tg_table_name, coalesce(new.id, old.id), tg_op);
  return coalesce(new, old);
end $$;

create trigger audit_clients after insert or update or delete on clients for each row execute function log_change();
create trigger audit_assess after insert or update or delete on assessments for each row execute function log_change();
create trigger audit_form after insert or update or delete on formulations for each row execute function log_change();
create trigger audit_safety after insert or update or delete on safety_assessments for each row execute function log_change();
create trigger audit_consent after insert or update or delete on consents for each row execute function log_change();
