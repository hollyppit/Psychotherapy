import { useState } from 'react';
import { CaseBoard } from './components/CaseBoard';
import type { CaseInput } from './lib/scoring';
import { isDemo } from './lib/supabase';

// 데모용 샘플 사례 (실제 데이터 아님). 단계 2에서 Supabase 조회로 교체.
const SAMPLE: { code: string; input: CaseInput }[] = [
  {
    code: 'C-DEMO-001',
    input: {
      phq9: [2, 2, 1, 2, 1, 2, 1, 1, 0], gad7: [1, 1, 2, 1, 0, 1, 1],
      sct: [
        { text: '남의 눈치를 많이 본다', valence: -1 }, { text: '각자 바쁘다', valence: 0 },
        { text: '별로 관심 없을 것 같다', valence: -1 }, { text: '일을 계속할 수 있을지', valence: -1 },
        { text: '또 하루가 시작됐구나 싶다', valence: -1 }, { text: '그림 그리기', valence: 1 },
        { text: '주로 듣는 편이다', valence: 0 }, { text: '', valence: 0 },
        { text: '잘 모르겠다', valence: -1 }, { text: '생각이 많아진다', valence: -1 },
      ],
      draw: [0, 3], beh: [1, 2, 4],
    },
  },
  {
    code: 'C-DEMO-002',
    input: {
      phq9: [1, 1, 0, 1, 0, 0, 1, 0, 1], gad7: [3, 3, 2, 2, 2, 1, 2],
      sct: Array(10).fill(0).map(() => ({ text: '', valence: 0 as const })),
      draw: [4], beh: [3, 6],
    },
  },
];

export default function App() {
  const [sel, setSel] = useState(0);
  return (
    <>
      <header className="app">
        <div className="wrap">
          <h1 style={{ fontSize: 20, color: 'var(--deep)' }}>사례개념화 보드</h1>
          {isDemo && <span className="demo">데모 모드 · 샘플 데이터, 저장 안 됨 (.env 설정 시 Supabase 연결)</span>}
        </div>
      </header>
      <main className="wrap layout">
        <nav className="clients" aria-label="내담자">
          {SAMPLE.map((c, i) => (
            <button key={c.code} className={i === sel ? 'on' : ''} onClick={() => setSel(i)}>{c.code}</button>
          ))}
        </nav>
        <section><CaseBoard {...SAMPLE[sel]} /></section>
      </main>
    </>
  );
}
