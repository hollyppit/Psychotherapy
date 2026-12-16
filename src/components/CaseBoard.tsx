import type { ReactNode } from 'react';
import { DIMS, type Source } from '../data/instruments';
import { DEFAULT_WEIGHTS, gadBand, hasRisk, phqBand, scores, signals, synthesize, taken, type CaseInput } from '../lib/scoring';

const SOURCES: [Source, string][] = [['scale', '척도'], ['beh', '행동'], ['sct', '문장'], ['draw', '그림']];

// banner 를 주면 기본 위험 경고 대신 그것을 쓴다(실제 사례는 안전평가 기록 상태까지 따로 보여준다)
export function CaseBoard({ code, input, banner }: { code: string; input: CaseInput; banner?: ReactNode }) {
  const sc = scores(input);
  const sig = signals(input);
  const rows = synthesize(input);

  return (
    <div>
      <h2>{code} · 한눈에 보기</h2>
      {banner !== undefined ? banner : hasRisk(input) && (
        <div className="risk" role="alert" style={{ marginTop: 14 }}>
          위험 신호 — 종합 판단 전에 안전평가(계획·수단·시기·보호요인)를 기록하세요. 자살예방상담전화 109 · 응급 119
        </div>
      )}
      <div className="stats">
        <div><strong>{taken(input.phq9) ? sc.phq9 : '—'}</strong>PHQ-9 · {taken(input.phq9) ? phqBand(sc.phq9) : '미실시'}</div>
        <div><strong>{taken(input.gad7) ? sc.gad7 : '—'}</strong>GAD-7 · {taken(input.gad7) ? gadBand(sc.gad7) : '미실시'}</div>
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
