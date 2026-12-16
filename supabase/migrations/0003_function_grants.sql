-- Supabase 보안 점검 반영: 내부 함수는 로그인 사용자만, 트리거 함수는 직접 호출 불가
revoke execute on function cs_my_center(), cs_is_admin() from public, anon;
grant execute on function cs_my_center(), cs_is_admin() to authenticated;
revoke execute on function cs_log_change() from public, anon, authenticated;
alter function cs_has_assessment_consent(uuid) set search_path = public;
