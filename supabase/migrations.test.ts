// 마이그레이션을 실제 Postgres(WASM)에 적용해 온보딩·RLS 를 검증한다.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-0000-0000-00000000000a'; // 센터1 관리자
const B = '00000000-0000-0000-0000-00000000000b'; // 센터1 상담자
const C = '00000000-0000-0000-0000-00000000000c'; // 센터2 관리자

let db: PGlite;

async function as(uid: string | null) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? '']);
  await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
}
const rows = async (sql: string, p: unknown[] = []) => (await db.query<Record<string, any>>(sql, p)).rows;
const invite = async () => (await rows('select code from cs_create_invite()'))[0].code as string;

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  // Supabase 가 제공하는 것들의 최소 대체물
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}');
    create schema extensions;
    grant usage on schema extensions to anon, authenticated;
    -- 지식 창고 마이그레이션이 만드는 원장 확인 함수의 대체물: A 와 C 만 원장
    create function kb_is_owner() returns boolean language sql stable as
      $$ select coalesce(auth.uid() in ('${A}', '${C}'), false) $$;
  `);
  const dir = new URL('./migrations/', import.meta.url);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
}, 60_000);

describe('온보딩과 센터 격리', () => {
  let code = '';

  it('로그인하지 않으면 센터를 만들 수 없다', async () => {
    await as(null);
    await expect(rows(`select cs_create_center('x', 'y')`)).rejects.toThrow(/permission denied/);
  });

  it('센터를 만든 사람은 관리자가 된다', async () => {
    await as(A);
    await rows(`select cs_create_center('센터1', '상담자A', '')`);
    expect(await rows('select role, credential from cs_counselors')).toEqual([{ role: 'admin', credential: null }]);
    await expect(rows(`select cs_create_center('또', '또')`)).rejects.toThrow(/already_onboarded/);
  });

  it('초대 코드는 한 번만 쓸 수 있고, 참여자는 일반 상담자다', async () => {
    await as(A);
    code = await invite();
    await as(B);
    await rows('select cs_join_center($1, $2)', [` ${code.toLowerCase()} `, '상담자B']);
    expect((await rows('select role from cs_counselors where id = $1', [B]))[0].role).toBe('counselor');
    await expect(invite()).rejects.toThrow(/admin_only/);
    await as(C);
    await expect(rows('select cs_join_center($1, $2)', [code, 'C'])).rejects.toThrow(/invalid_invite/);
  });

  it('만료된 코드는 거부한다', async () => {
    await as(A);
    const old = await invite();
    await db.exec('reset role');
    await db.query(`update cs_center_invites set expires_at = now() - interval '1 second' where code = $1`, [old]);
    await as(C);
    await expect(rows('select cs_join_center($1, $2)', [old, 'C'])).rejects.toThrow(/invalid_invite/);
  });

  it('다른 센터의 자료는 보이지도, 써지지도 않는다', async () => {
    await as(A);
    const center1 = (await rows('select id from cs_centers'))[0].id;
    const client = (await rows(`insert into cs_clients(center_id, code) values ($1, 'C-1') returning id`, [center1]))[0].id;
    const session = (await rows(
      `insert into cs_sessions(client_id, counselor_id, held_on, number) values ($1, $2, '2026-12-16', 1) returning id`,
      [client, A]))[0].id;

    await as(C);
    await rows(`select cs_create_center('센터2', '상담자C')`);
    expect(await rows('select * from cs_clients')).toEqual([]);
    expect(await rows('select name from cs_centers')).toEqual([{ name: '센터2' }]);
    await expect(rows(
      `insert into cs_safety_assessments(session_id, action_taken, created_by) values ($1, 'x', $2)`,
      [session, C])).rejects.toThrow(/row-level security/);
  });

  it('감사 로그는 자기 센터 관리자만 본다', async () => {
    await as(A);
    const mine = await rows('select distinct actor from cs_audit_log');
    expect(mine.map(r => r.actor).sort()).toEqual([A, B]);
    await as(B);
    expect(await rows('select * from cs_audit_log')).toEqual([]);
    await expect(rows('select * from cs_center_invites')).rejects.toThrow(/permission denied/);
  });
});

describe('조회 기록', () => {
  it('자기 센터 내담자를 열면 VIEW 가 남고, 다른 센터 것은 거부한다', async () => {
    await as(A);
    const client = (await rows('select id from cs_clients'))[0].id;
    await rows('select cs_log_view($1)', [client]);
    expect(await rows("select actor from cs_audit_log where action = 'VIEW'")).toEqual([{ actor: A }]);
    await as(C);
    await expect(rows('select cs_log_view($1)', [client])).rejects.toThrow(/not_found/);
  });
});

describe('동의', () => {
  it('세 가지가 모두 있어야 평가를 저장하고, 안전평가는 동의 없이도 남긴다', async () => {
    await as(A);
    const session = (await rows('select id, client_id from cs_sessions limit 1'))[0];
    const agree = (kind: string) => rows(
      `insert into cs_consents(client_id, kind, version, recorded_by) values ($1, $2, 'v', $3)`, [session.client_id, kind, A]);
    const assess = () => rows(
      `insert into cs_assessments(session_id, type, payload, created_by) values ($1, 'phq9', '{}', $2)`, [session.id, A]);
    await rows(`insert into cs_safety_assessments(session_id, action_taken, created_by) values ($1, 'x', $2)`, [session.id, A]);
    await agree('assessment');
    await expect(assess()).rejects.toThrow(/row-level security/);
    await agree('personal_info');
    await agree('sensitive_info');
    await assess();
    await rows(`update cs_consents set withdrawn_at = now() where kind = 'sensitive_info'`);
    await expect(assess()).rejects.toThrow(/row-level security/);
  });
});

describe('관리자 화면', () => {
  it('원장이 아니면 센터를 만들거나 비밀번호를 다룰 수 없다', async () => {
    await as(B);
    await expect(rows(`select kb_admin_has_password()`)).rejects.toThrow(/not_owner/);
    await expect(rows(`select kb_admin_set_password('123456')`)).rejects.toThrow(/not_owner/);
    await expect(rows(`select kb_admin_unlock('123456')`)).rejects.toThrow(/not_owner/);
    await as(null);
    await expect(rows(`select kb_admin_unlock('123456')`)).rejects.toThrow(/permission denied/);
  });

  it('비밀번호를 정하고 맞는 것만 통과시킨다', async () => {
    await as(A);
    expect((await rows('select kb_admin_has_password() v'))[0].v).toBe(false);
    await expect(rows(`select kb_admin_set_password('123')`)).rejects.toThrow(/password_too_short/);
    await rows(`select kb_admin_set_password('secret-1')`);
    expect((await rows(`select kb_admin_unlock('secret-1') v`))[0].v).toBe(true);
    expect((await rows(`select kb_admin_unlock('nope') v`))[0].v).toBe(false);
    await expect(rows('select * from kb_admin_gate')).rejects.toThrow(/permission denied/);
  });

  it('바꿀 때는 현재 비밀번호가 필요하다', async () => {
    await as(A);
    await expect(rows(`select kb_admin_set_password('secret-2')`)).rejects.toThrow(/wrong_password/);
    await rows(`select kb_admin_set_password('secret-2', 'secret-1')`);
    expect((await rows(`select kb_admin_unlock('secret-2') v`))[0].v).toBe(true);
  });
});
