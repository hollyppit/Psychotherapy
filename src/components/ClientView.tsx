// 내담자 한 명: 위험 경고 → 한눈에 보기 / 평가 입력 / 동의
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { errorText } from '../lib/authErrors';
import { isRisk, riskState, toCaseInput, today, type AssessmentRow } from '../lib/case';
import { CaseBoard } from './CaseBoard';
import type { Client } from './Clients';
import { CheckForm, ScaleForm, SctForm, type Save } from './Entry';

const TABS = [['sum', '한눈에 보기'], ['scale', 'PHQ-9 · GAD-7'], ['sct', '문장완성'], ['draw', '그림'], ['beh', '행동관찰'], ['consent', '동의']] as const;
type Tab = (typeof TABS)[number][0];

const CONSENTS = [['personal_info', '개인정보 수집·이용'], ['sensitive_info', '민감정보(심리검사 결과) 처리'], ['assessment', '심리평가 실시']] as const;
const CONSENT_VERSION = '2026-12-16';
const FIELDS = [['plan', '계획'], ['means', '수단'], ['timing', '시기'], ['protective_factors', '보호요인'], ['action_taken', '조치 (연계·보호자 연락 등)']] as const;

interface Consent { id: string; kind: string; agreed_at: string; withdrawn_at: string | null }
type Safety = { id: string; created_at: string } & Record<(typeof FIELDS)[number][0], string | null>;
interface Data { rows: AssessmentRow[]; safety: Safety[]; consents: Consent[] }
type SessionId = () => Promise<{ id?: string; error?: string }>;

export function ClientView({ sb, userId, client }: { sb: SupabaseClient; userId: string; client: Client }) {
  const [data, setData] = useState<Data>();
  const [tab, setTab] = useState<Tab>('sum');
  const [date, setDate] = useState(() => today());
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [a, s, c] = await Promise.all([
      sb.from('cs_assessments').select('type, payload, risk_flag, created_at, session:cs_sessions!inner(client_id, held_on)').eq('session.client_id', client.id),
      sb.from('cs_safety_assessments').select('id, plan, means, timing, protective_factors, action_taken, created_at, session:cs_sessions!inner(client_id)').eq('session.client_id', client.id).order('created_at', { ascending: false }),
      sb.from('cs_consents').select('id, kind, agreed_at, withdrawn_at').eq('client_id', client.id),
    ]);
    const failed = a.error ?? s.error ?? c.error;
    if (failed) return setError(errorText(failed.message));
    setError('');
    setData({
      rows: (a.data as unknown as (AssessmentRow & { session: { held_on: string } })[]).map(r => ({ ...r, held_on: r.session.held_on })),
      safety: s.data as unknown as Safety[],
      consents: c.data as Consent[],
    });
  }, [sb, client.id]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    // 조회 기록(원칙 5)
    void sb.rpc('cs_log_view', { p_client: client.id }).then(r => { if (r.error) setError(errorText(r.error.message)); });
  }, [sb, client.id]);

  // 같은 날짜의 회기가 있으면 거기에, 없으면 다음 회차로 만든다
  const sessionId: SessionId = async () => {
    const found = await sb.from('cs_sessions').select('id').eq('client_id', client.id).eq('held_on', date).limit(1).maybeSingle();
    if (found.error) return { error: errorText(found.error.message) };
    if (found.data) return { id: found.data.id as string };
    const last = await sb.from('cs_sessions').select('number').eq('client_id', client.id).order('number', { ascending: false }).limit(1).maybeSingle();
    if (last.error) return { error: errorText(last.error.message) };
    const made = await sb.from('cs_sessions')
      .insert({ client_id: client.id, counselor_id: userId, held_on: date, number: ((last.data?.number as number) ?? 0) + 1 })
      .select('id').single();
    return made.error ? { error: errorText(made.error.message) } : { id: made.data.id as string };
  };

  const save: Save = async (type, payload, total) => {
    const session = await sessionId();
    if (!session.id) return session.error!;
    const r = await sb.from('cs_assessments').insert({ session_id: session.id, type, payload, total, risk_flag: isRisk(type, payload), created_by: userId });
    if (r.error) return errorText(r.error.message);
    await load();
    return '';
  };

  if (!data) {
    return <section>{error ? <><p className="error" role="alert">{error}</p><button onClick={() => void load()}>다시 시도</button></> : <p>불러오는 중…</p>}</section>;
  }

  const consented = CONSENTS.every(([k]) => data.consents.some(c => c.kind === k && !c.withdrawn_at));
  const risk = riskState(data.rows, data.safety);
  const entry = (key: Tab, form: ReactNode) => <div hidden={tab !== key}>{form}</div>;
  const entering = tab !== 'sum' && tab !== 'consent';

  return (
    <section>
      <h2 style={{ marginBottom: 14 }}>{client.code}{client.birth_year ? ` · ${client.birth_year}년생` : ''}</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {risk.warn && (
        <>
          <div className="risk" role="alert">
            위험 신호 — {risk.needsSafety ? '종합 판단 전에 안전평가를 기록하세요.' : '안전평가 기록이 있습니다. 계속 살펴 주세요.'} 자살예방상담전화 109 · 응급 119
          </div>
          <SafetyForm sb={sb} userId={userId} sessionId={sessionId} records={data.safety} needed={risk.needsSafety} onSaved={load} />
        </>
      )}

      <nav className="tabs" style={{ margin: '0 0 16px' }}>
        {TABS.map(([k, label]) => <button key={k} className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}
      </nav>

      {tab === 'sum' && (data.rows.length
        ? <CaseBoard code={client.code} input={toCaseInput(data.rows)} banner={null} />
        : <p className="demo">아직 저장된 평가가 없습니다.</p>)}

      {tab === 'consent' && <ConsentPanel sb={sb} userId={userId} clientId={client.id} consents={data.consents} onChange={load} />}

      {entering && (consented
        ? <label className="date">회기 날짜 <input type="date" max={today()} value={date} onChange={e => setDate(e.target.value || today())} /></label>
        : <p className="error">동의 세 가지를 먼저 기록해야 평가를 입력할 수 있습니다. <button onClick={() => setTab('consent')}>동의 기록하기</button></p>)}

      {/* 탭을 옮겨도 입력 중인 내용이 남도록 숨기기만 한다 */}
      {consented && (
        <>
          {entry('scale', <div className="grid2"><ScaleForm type="phq9" save={save} /><ScaleForm type="gad7" save={save} /></div>)}
          {entry('sct', <SctForm save={save} />)}
          {entry('draw', <CheckForm type="draw" save={save} />)}
          {entry('beh', <CheckForm type="behavior" save={save} />)}
        </>
      )}
    </section>
  );
}

function ConsentPanel({ sb, userId, clientId, consents, onChange }: {
  sb: SupabaseClient; userId: string; clientId: string; consents: Consent[]; onChange: () => Promise<void>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(q: PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true); setError('');
    const r = await q;
    if (r.error) setError(errorText(r.error.message));
    await onChange();
    setBusy(false);
  }

  return (
    <div>
      <p className="demo">서면 등으로 동의를 받은 뒤 기록합니다.</p>
      {CONSENTS.map(([kind, label]) => {
        const now = consents.find(c => c.kind === kind && !c.withdrawn_at);
        return (
          <div key={kind} className="row consent">
            <span>{label}</span>
            <span className="demo">{now ? `동의 ${new Date(now.agreed_at).toLocaleDateString('ko-KR')}` : '없음'}</span>
            {now
              ? <button disabled={busy} onClick={() => { if (window.confirm(`${label} 동의 철회를 기록할까요?`)) void run(sb.from('cs_consents').update({ withdrawn_at: new Date().toISOString() }).eq('id', now.id)); }}>철회 기록</button>
              : <button className="prim" disabled={busy} onClick={() => void run(sb.from('cs_consents').insert({ client_id: clientId, kind, version: CONSENT_VERSION, recorded_by: userId }))}>동의 받음</button>}
          </div>
        );
      })}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function SafetyForm({ sb, userId, sessionId, records, needed, onSaved }: {
  sb: SupabaseClient; userId: string; sessionId: SessionId; records: Safety[]; needed: boolean; onSaved: () => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!values.action_taken?.trim()) return setError('조치 내용을 적어 주세요.');
    setBusy(true); setError('');
    const session = await sessionId();
    const failed = session.id
      ? (await sb.from('cs_safety_assessments').insert({ ...values, session_id: session.id, created_by: userId })).error?.message
      : session.error;
    setBusy(false);
    if (failed) return setError(session.id ? errorText(failed) : failed);
    setValues({});
    await onSaved();
  }

  return (
    <details className="card safety" open={needed || undefined}>
      <summary>안전평가 {records.length ? `기록 ${records.length}건` : '기록'}</summary>
      <form className="form" onSubmit={submit}>
        {FIELDS.map(([k, label]) => (
          <label key={k}>{label}<textarea rows={2} value={values[k] ?? ''} onChange={e => setValues(v => ({ ...v, [k]: e.target.value }))} /></label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="prim" disabled={busy}>안전평가 저장</button>
      </form>
      {records.map(r => (
        <p key={r.id}>
          <b>{new Date(r.created_at).toLocaleString('ko-KR')}</b><br />
          {FIELDS.filter(([k]) => r[k]).map(([k, label]) => `${label}: ${r[k]}`).join(' / ')}
        </p>
      ))}
    </details>
  );
}
