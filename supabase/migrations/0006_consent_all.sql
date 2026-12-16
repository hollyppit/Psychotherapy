-- 화면과 같은 기준을 DB 에서도 강제: 평가 저장에는 동의 세 가지가 모두 있어야 한다.
-- 안전평가(cs_safety_assessments)와 회기에는 걸지 않는다. 위기 기록은 동의가 없어도 남길 수 있어야 한다(원칙 4).
create or replace function cs_has_assessment_consent(cid uuid) returns boolean
language sql stable set search_path = public as $$
  select count(distinct kind) = 3 from cs_consents where client_id = cid and withdrawn_at is null
$$;
