// 평가 입력. 저장할 때마다 새 기록이 쌓인다(고치거나 지우지 않는다).
import { useState, type FormEvent } from 'react';
import { BEHAVIORS, DIMS, DRAW_FEATURES, GAD7, LIKERT4, PHQ9, SCT, type Dim } from '../data/instruments';
import { isRisk, type AssessmentType, type Payload } from '../lib/case';
import { gadBand, phqBand, type Answer } from '../lib/scoring';

// 반환값은 실패 사유, 성공이면 ''
export type Save = (type: AssessmentType, payload: Payload, total: number | null) => Promise<string>;

function useSave(save: Save, reset: () => void) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  async function run(type: AssessmentType, payload: Payload, total: number | null = null) {
    setBusy(true); setMsg(undefined);
    const error = await save(type, payload, total);
    setBusy(false);
    setMsg(error ? { ok: false, text: error } : { ok: true, text: '저장했습니다.' });
    if (!error) reset();
  }
  const note = msg && <p className={msg.ok ? 'demo' : 'error'} role="status">{msg.text}</p>;
  return { busy, run, note, fail: (text: string) => setMsg({ ok: false, text }) };
}

const CRISIS = <div className="risk" role="alert">위험 신호 — 지금 안전평가를 진행하세요. 자살예방상담전화 109 · 응급 119</div>;

export function ScaleForm({ type, save }: { type: 'phq9' | 'gad7'; save: Save }) {
  const items = type === 'phq9' ? PHQ9 : GAD7;
  const [answers, setAnswers] = useState<Answer[]>(() => items.map(() => null));
  const { busy, run, note, fail } = useSave(save, () => setAnswers(items.map(() => null)));
  const left = answers.filter(v => v == null).length;
  const total = answers.reduce<number>((s, v) => s + (v ?? 0), 0);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (left) return fail(`${left}문항이 남았습니다. 모두 고른 뒤 저장하세요.`);
    void run(type, { answers }, total);
  }

  return (
    <form onSubmit={submit}>
      <h3>{type === 'phq9' ? 'PHQ-9 (우울)' : 'GAD-7 (불안)'}</h3>
      <p className="demo">지난 2주 동안 얼마나 자주 불편을 겪었는지</p>
      {items.map((q, i) => (
        <fieldset key={q} className="q">
          <legend>{i + 1}. {q}</legend>
          <div className="row">
            {LIKERT4.map((label, v) => (
              <button type="button" key={label} className={answers[i] === v ? 'on' : ''} aria-pressed={answers[i] === v}
                onClick={() => setAnswers(a => a.map((x, j) => (j === i ? v : x)))}>{label}</button>
            ))}
          </div>
        </fieldset>
      ))}
      {isRisk(type, { answers }) && CRISIS}
      <p className="demo">{left ? `응답 ${items.length - left}/${items.length}` : `${total}점 · ${type === 'phq9' ? phqBand(total) : gadBand(total)}`}</p>
      {note}
      <button className="prim" disabled={busy}>저장</button>
    </form>
  );
}

const emptySct = () => SCT.map(() => ({ text: '', valence: null as -1 | 0 | 1 | null }));

export function SctForm({ save }: { save: Save }) {
  const [items, setItems] = useState(emptySct);
  const { busy, run, note, fail } = useSave(save, () => setItems(emptySct()));
  const set = (i: number, patch: Partial<(typeof items)[number]>) => setItems(a => a.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function submit(e: FormEvent) {
    e.preventDefault();
    const filled = items.filter(x => x.text.trim());
    if (!filled.length) return fail('입력한 응답이 없습니다.');
    if (filled.some(x => x.valence == null)) return fail('적은 응답마다 정서 방향(부정·중립·긍정)을 골라 주세요.');
    void run('sct', { items: items.map(x => ({ text: x.text.trim(), valence: x.valence ?? 0 })) });
  }

  return (
    <form onSubmit={submit}>
      <p className="demo">자체 작성 문항입니다. 정서 방향은 상담자가 직접 고릅니다.</p>
      {SCT.map(([stem, dim], i) => (
        <fieldset key={stem} className="q">
          <legend>{i + 1}. {stem} …</legend>
          <input aria-label={stem} value={items[i].text} onChange={e => set(i, { text: e.target.value })} />
          <div className="row">
            <span className="demo">{DIMS[dim]}</span>
            {([[-1, '부정'], [0, '중립'], [1, '긍정']] as const).map(([v, label]) => (
              <button type="button" key={v} className={items[i].valence === v ? 'on' : ''} aria-pressed={items[i].valence === v}
                onClick={() => set(i, { valence: v })}>{label}</button>
            ))}
          </div>
        </fieldset>
      ))}
      {note}
      <button className="prim" disabled={busy}>저장</button>
    </form>
  );
}

export function CheckForm({ type, save }: { type: 'draw' | 'behavior'; save: Save }) {
  const items: [string, Dim][] = type === 'draw' ? DRAW_FEATURES : BEHAVIORS;
  const [picked, setPicked] = useState<number[]>([]);
  const [none, setNone] = useState(false);
  const { busy, run, note, fail } = useSave(save, () => { setPicked([]); setNone(false); });

  function submit(e: FormEvent) {
    e.preventDefault();
    // 아무것도 안 고른 채 저장되면 '해당 없음'이 되어 버리므로 명시하게 한다
    if (!picked.length && !none) return fail('관찰된 항목을 고르거나 "해당 없음"을 체크하세요.');
    void run(type, { picked: [...picked].sort((a, b) => a - b) });
  }

  return (
    <form onSubmit={submit}>
      <p className="demo">{type === 'draw'
        ? '투사적 그림검사는 타당도 근거가 약합니다. 여기 체크하는 특징은 진단이 아니라 면담에서 확인할 가설입니다.'
        : '회기 중 실제로 관찰한 것만 체크합니다.'}</p>
      {items.map(([label, dim], i) => (
        <label key={label} className="check">
          <input type="checkbox" checked={picked.includes(i)}
            onChange={e => { setNone(false); setPicked(p => (e.target.checked ? [...p, i] : p.filter(x => x !== i))); }} />
          <span>{label} <span className="demo">→ {DIMS[dim]} 가설</span></span>
        </label>
      ))}
      <label className="check">
        <input type="checkbox" checked={none} onChange={e => { setNone(e.target.checked); if (e.target.checked) setPicked([]); }} />
        <span>해당 없음</span>
      </label>
      {isRisk(type, { picked }) && CRISIS}
      {note}
      <button className="prim" disabled={busy}>저장</button>
    </form>
  );
}
