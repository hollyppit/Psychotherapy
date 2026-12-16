import { DIMS, type Source } from '../data/instruments';
import { DEFAULT_WEIGHTS, gadBand, hasRisk, phqBand, scores, signals, synthesize, type CaseInput } from '../lib/scoring';

const SOURCES: [Source, string][] = [['scale', '척도'], ['beh', '행동'], ['sct', '문장'], ['draw', '그림']];

export function CaseBoard({ code, input }: { code: string; input: CaseInput }) {
  const sc = scores(input);
  const sig = signals(input);
  const rows = synthesize(input);

  return (
    <div>
      <h2>{code} · 한눈에 보기</h2>
      {hasRisk(input) && (
        <div className="risk" role="alert" style={{ marginTop: 14 }}>
          위험 신호 — 종합 판단 전에 안전평가(계획·수단·시기·보호요인)를 기록하세요. 자살예방상담전화 109 · 응급 119
        </div>
      )}
      <div className="stats">
        <div><strong>{sc.phq9}</strong>PHQ-9 · {phqBand(sc.phq9)}</div>
        <div><strong>{sc.gad7}</strong>GAD-7 · {gadBand(sc.gad7)}</div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>영역</th>
              {SOURCES.map(([k, n]) => <th key={k}>{n} ×{DEFAULT_WEIGHTS[k]}</th>)}
              <th>가중 종합</th><th>수렴</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.dim}>
                <td><b>{DIMS[r.dim]}</b></td>
                {SOURCES.map(([k]) => {
                  const v = sig[r.dim][k];
                  return (
                    <td key={k}>
                      {v == null ? '—' : (
                        <span className="cell" style={{
                          background: `color-mix(in srgb, #0f9a76 ${Math.round(v * 85)}%, #f4faf6)`,
                          color: v > 0.45 ? '#fff' : 'inherit',
                        }}>{Math.round(v * 100)}</span>
                      )}
                    </td>
                  );
                })}
                <td><b>{r.weighted}</b></td>
                <td>
                  <span className={`badge ${r.status === '작업가설' ? 'b2' : r.status === '단일 출처' ? 'b1' : ''}`}>
                    {r.status === '작업가설' ? `작업가설 ${r.converging}` : r.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="demo" style={{ marginTop: 16 }}>
        시스템은 출처 간 수렴만 표시합니다. 사례개념화와 최종 판단은 상담자가 작성·서명합니다.
      </p>
    </div>
  );
}
