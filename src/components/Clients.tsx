// 내담자 목록과 등록. 실명은 받지 않고 코드명만 쓴다(원칙 5).
import { useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorText } from '../lib/authErrors';
import { nextCode } from '../lib/case';

export interface Client { id: string; code: string; birth_year: number | null }

export function Clients({ sb, userId, clients, selected, onSelect, onAdded }: {
  sb: SupabaseClient; userId: string; clients: Client[]; selected?: string; onSelect: (id: string) => void; onAdded: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [birth, setBirth] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function start() {
    setCode(nextCode(clients.map(c => c.code), new Date().getFullYear()));
    setBirth(''); setError(''); setOpen(true);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    const me = await sb.from('cs_counselors').select('center_id').eq('id', userId).single();
    const res = me.error ? me : await sb.from('cs_clients')
      .insert({ center_id: me.data.center_id, assigned_to: userId, code: code.trim(), birth_year: birth ? Number(birth) : null })
      .select('id').single();
    setBusy(false);
    if (res.error) return setError(errorText(res.error.message));
    setOpen(false);
    onAdded((res.data as unknown as { id: string }).id);
  }

  return (
    <nav className="clients" aria-label="내담자">
      {clients.map(c => (
        <button key={c.id} className={c.id === selected ? 'on' : ''} onClick={() => onSelect(c.id)}>{c.code}</button>
      ))}
      {!open
        ? <button onClick={start}>+ 내담자 등록</button>
        : (
          <form className="form card" onSubmit={submit}>
            <label>코드명 (실명 금지)<input required value={code} onChange={e => setCode(e.target.value)} /></label>
            <label>출생연도 (선택)<input type="number" min={1900} max={new Date().getFullYear()} value={birth} onChange={e => setBirth(e.target.value)} /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row">
              <button className="prim" disabled={busy}>등록</button>
              <button type="button" onClick={() => setOpen(false)}>취소</button>
            </div>
          </form>
        )}
    </nav>
  );
}
