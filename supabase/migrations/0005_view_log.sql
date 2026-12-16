-- 조회 기록(원칙 5: 모든 조회·수정은 감사 로그에). 화면에서 내담자를 열 때 부른다.
create function cs_log_view(p_client uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from cs_clients where id = p_client and center_id = cs_my_center()) then
    raise exception 'not_found';
  end if;
  insert into cs_audit_log(actor, table_name, row_id, action, center_id)
  values (auth.uid(), 'cs_clients', p_client, 'VIEW', cs_my_center());
end $$;

revoke execute on function cs_log_view(uuid) from public, anon;
grant execute on function cs_log_view(uuid) to authenticated;

create trigger audit_sessions after insert or update or delete on cs_sessions for each row execute function cs_log_change();
