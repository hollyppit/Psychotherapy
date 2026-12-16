// Supabase 연결 모드: 로그인 → 사례 보드. 1인용이라 센터는 첫 로그인 때 알아서 만든다.
import { useCallback, useEffect, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Admin } from '../admin/Admin';
import { errorText } from '../lib/authErrors';
import { AuthScreen } from './AuthScreen';
import { ClientView } from './ClientView';
import { Clients, type Client } from './Clients';

export function Workspace({ sb }: { sb: SupabaseClient }) {
  // undefined = 확인 중
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  if (session === undefined) return <p className="wrap narrow">불러오는 중…</p>;
  if (!session) return <AuthScreen sb={sb} />;
  // key: 계정이 바뀌면 이전 센터 화면 상태를 버린다
  return <Pages key={session.user.id} sb={sb} userId={session.user.id} />;
}

// '#admin' 주소면 관리자 화면. 즐겨찾기해 두면 바로 열린다.
function Pages({ sb, userId }: { sb: SupabaseClient; userId: string }) {
  const [admin, setAdmin] = useState(() => window.location.hash === '#admin');
  useEffect(() => {
    const onHash = () => setAdmin(window.location.hash === '#admin');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (!admin) return <Center sb={sb} userId={userId} />;
  return (
    <>
      <header className="app">
        <div className="wrap">
          <h1 style={{ fontSize: 20, color: 'var(--deep)' }}>관리자</h1>
          <button onClick={() => { window.location.hash = ''; }}>← 사례 보드</button>
        </div>
      </header>
      <Admin sb={sb} userId={userId} />
    </>
  );
}

const adminButton = <button onClick={() => { window.location.hash = 'admin'; }}>관리자</button>;

function Center({ sb, userId }: { sb: SupabaseClient; userId: string }) {
  // undefined = 확인 중
  const [clients, setClients] = useState<Client[]>();
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const me = await sb.from('cs_counselors').select('id').eq('id', userId).maybeSingle();
    if (me.error) return setError(errorText(me.error.message));
    if (!me.data) {
      // 원장 계정만 만들 수 있다(DB 에서 확인). 동시에 두 번 불려 이미 만들어진 경우는 통과.
      const made = await sb.rpc('cs_create_center', { p_center_name: '내 상담실', p_display_name: '원장' });
      if (made.error && !/already_onboarded/.test(made.error.message)) return setError(errorText(made.error.message));
    }
    const list = await sb.from('cs_clients').select('id, code, birth_year').order('code');
    if (list.error) return setError(errorText(list.error.message));
    setClients(list.data as Client[]);
  }, [sb, userId]);

  useEffect(() => { void load(); }, [load]);

  const logout = <button onClick={() => void sb.auth.signOut()}>로그아웃</button>;

  if (clients === undefined) {
    return (
      <main className="wrap narrow">
        {error ? <><p className="error" role="alert">{error}</p><div className="tabs"><button onClick={() => void load()}>다시 시도</button>{adminButton}{logout}</div></> : <p>불러오는 중…</p>}
      </main>
    );
  }

  const current = clients.find(c => c.id === selected);
  return (
    <>
      <header className="app">
        <div className="wrap">
          <h1 style={{ fontSize: 20, color: 'var(--deep)' }}>사례개념화 보드</h1>
          <div className="who">
            {adminButton}
            {logout}
          </div>
        </div>
      </header>
      <main className="wrap layout">
        <Clients sb={sb} userId={userId} clients={clients} selected={selected} onSelect={setSelected}
          onAdded={id => { setSelected(id); void load(); }} />
        {current
          ? <ClientView key={current.id} sb={sb} userId={userId} client={current} />
          : <section>{error ? <p className="error" role="alert">{error}</p> : <p className="demo">{clients.length ? '내담자를 선택하세요.' : '먼저 내담자를 등록하세요.'}</p>}</section>}
      </main>
    </>
  );
}
