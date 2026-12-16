import { useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorText } from '../lib/authErrors';

// 1인용: 센터 만들기만 제공한다. 초대 참여(join_center)는 DB 에만 남겨 둔다.
export function Onboarding({ sb, onDone }: { sb: SupabaseClient; onDone: () => void }) {
  const [center, setCenter] = useState('');
  const [name, setName] = useState('');
  const [credential, setCredential] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const res = await sb.rpc('cs_create_center', { p_center_name: center, p_display_name: name, p_credential: credential });
    setBusy(false);
    if (res.error) setError(errorText(res.error.message));
    else onDone();
  }

  return (
    <main className="wrap narrow">
      <h2>처음 설정</h2>
      <form className="form" onSubmit={submit}>
        <label>센터(상담실) 이름
          <input required value={center} onChange={e => setCenter(e.target.value)} />
        </label>
        <label>상담자 이름
          <input required autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
        </label>
        <label>보유 자격 (선택)
          <input placeholder="예: 상담심리사 1급" value={credential} onChange={e => setCredential(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="prim" disabled={busy}>{busy ? '처리 중…' : '시작하기'}</button>
      </form>
    </main>
  );
}
