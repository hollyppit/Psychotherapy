// Supabase 연결 모드: 로그인 → 온보딩 → 센터 화면
import { useCallback, useEffect, useState } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { Admin } from '../admin/Admin';
import { errorText } from '../lib/authErrors';
import { AuthScreen } from './AuthScreen';
import { SampleBoard } from './SampleBoard';
import { Onboarding } from './Onboarding';

interface Profile { name: string; center: string; clients: string[] }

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
  // null = 소속 센터 없음(온보딩 필요)
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const me = await sb.from('cs_counselors').select('display_name, centers:cs_centers(name)').eq('id', userId).maybeSingle();
    if (me.error) return setError(errorText(me.error.message));
    if (!me.data) return setProfile(null);
    const list = await sb.from('cs_clients').select('code').order('code');
    if (list.error) return setError(errorText(list.error.message));
    const row = me.data as unknown as { display_name: string; centers: { name: string } };
    setProfile({ name: row.display_name, center: row.centers.name, clients: list.data.map(c => c.code as string) });
  }, [sb, userId]);

  useEffect(() => { void load(); }, [load]);

  const logout = <button onClick={() => void sb.auth.signOut()}>로그아웃</button>;

  if (profile === undefined) {
    return (
      <main className="wrap narrow">
        {error ? <><p className="error" role="alert">{error}</p><div className="tabs"><button onClick={() => void load()}>다시 시도</button>{logout}</div></> : <p>불러오는 중…</p>}
      </main>
    );
  }
  if (profile === null) {
    return <><Onboarding sb={sb} onDone={() => void load()} /><div className="wrap narrow tabs">{adminButton}{logout}</div></>;
  }

  return (
    <>
      <header className="app">
        <div className="wrap">
          <h1 style={{ fontSize: 20, color: 'var(--deep)' }}>사례개념화 보드</h1>
          <div className="who">
            <span className="demo">{profile.center} · {profile.name}</span>
            {adminButton}
            {logout}
          </div>
        </div>
      </header>
      <main className="wrap" style={{ paddingTop: 24 }}>
        {error && <p className="error" role="alert">{error}</p>}
        <h2>내담자</h2>
        {profile.clients.length === 0
          ? <><p className="demo">아직 등록된 내담자가 없습니다. 내담자 등록은 다음 단계에서 추가됩니다. 아래는 샘플 사례입니다(저장 안 됨).</p><SampleBoard /></>
          : <ul>{profile.clients.map(c => <li key={c}>{c}</li>)}</ul>}
      </main>
    </>
  );
}
