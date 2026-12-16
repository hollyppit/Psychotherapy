// 관리자 화면: 원장 계정 확인 → 관리자 비밀번호 → 지식 창고
// 비밀번호는 서버에서 확인하는 화면 잠금이고, 자료 자체는 원장 계정(RLS)이 지킨다.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Items } from './knowledge/Items';
import { Upload } from './knowledge/Upload';
import { errorText } from './knowledge/errors';

const TABS = [['upload', '자료 올리기'], ['draft', '검토하기'], ['approved', '지식 검색']] as const;
// 탭(브라우저)을 닫기 전까지는 비밀번호를 다시 묻지 않는다
const KEY = 'admin-unlocked';

type State = 'checking' | 'not_owner' | 'set' | 'locked' | 'open';

export function Admin({ sb, userId }: { sb: SupabaseClient; userId: string }) {
  const [state, setState] = useState<State>('checking');
  const [error, setError] = useState('');

  const check = useCallback(async () => {
    setError('');
    const owner = await sb.rpc('kb_is_owner');
    if (owner.error) return setError(errorText(owner.error.message));
    if (owner.data !== true) return setState('not_owner');
    const has = await sb.rpc('kb_admin_has_password');
    if (has.error) return setError(errorText(has.error.message));
    if (!has.data) return setState('set');
    setState(sessionStorage.getItem(KEY) === userId ? 'open' : 'locked');
  }, [sb, userId]);
  useEffect(() => { void check(); }, [check]);

  function open() {
    sessionStorage.setItem(KEY, userId);
    setState('open');
  }
  function lock() {
    sessionStorage.removeItem(KEY);
    setState('locked');
  }

  return (
    <main className="wrap admin">
      {state === 'checking' && !error && <p role="status">확인 중…</p>}
      {error && <><p className="error" role="alert">{error}</p><button onClick={() => void check()}>다시 시도</button></>}
      {state === 'not_owner' && <p role="status">이 계정은 관리자 권한이 없습니다.</p>}
      {(state === 'set' || state === 'locked') && <Password key={state} sb={sb} first={state === 'set'} onOpen={open} />}
      {state === 'open' && <Knowledge sb={sb} onLock={lock} />}
    </main>
  );
}

function Password({ sb, first, onOpen }: { sb: SupabaseClient; first: boolean; onOpen: () => void }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (first && password !== again) return setError('두 비밀번호가 다릅니다.');
    setBusy(true); setError('');
    const r = first
      ? await sb.rpc('kb_admin_set_password', { p_new: password })
      : await sb.rpc('kb_admin_unlock', { p_password: password });
    setBusy(false);
    if (r.error) return setError(/password_too_short/.test(r.error.message) ? '4자 이상으로 정해 주세요.' : errorText(r.error.message));
    if (!first && r.data !== true) return setError('비밀번호가 맞지 않습니다.');
    onOpen();
  }

  return (
    <form className="form narrow" style={{ marginInline: 'auto' }} onSubmit={submit}>
      <h2>{first ? '관리자 비밀번호 정하기' : '관리자 비밀번호'}</h2>
      <label>{first ? '새 비밀번호 (4자 이상)' : '비밀번호'}
        <input type="password" required autoFocus autoComplete={first ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      {first && (
        <label>한 번 더
          <input type="password" required autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
        </label>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="prim" disabled={busy}>{busy ? '확인 중…' : first ? '정하고 들어가기' : '들어가기'}</button>
    </form>
  );
}

function Knowledge({ sb, onLock }: { sb: SupabaseClient; onLock: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('upload');
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2>지식 창고</h2>
        <button onClick={onLock}>잠그기</button>
      </div>
      <nav className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      {tab === 'upload' ? <Upload sb={sb} /> : <Items key={tab} sb={sb} status={tab} />}
    </>
  );
}
