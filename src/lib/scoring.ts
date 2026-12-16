import { BEHAVIORS, DIMS, DRAW_FEATURES, RISK_BEHAVIOR_INDEX, SCT, type Dim, type Source } from '../data/instruments';

// 근거 수준 순서만 반영한 임의 기본값 (연구 도출 수치 아님). 센터별로 조정 가능하게 할 것.
export const DEFAULT_WEIGHTS: Record<Source, number> = { scale: 0.9, beh: 0.6, sct: 0.45, draw: 0.25 };
export const SIGNAL_THRESHOLD = 0.5;
export const CONVERGENCE_MIN = 2;

export type Answer = number | null; // 0..3
export interface CaseInput {
  phq9: Answer[];
  gad7: Answer[];
  sct: { text: string; valence: -1 | 0 | 1 }[];
  draw?: number[]; // DRAW_FEATURES index. 없으면 미실시
  beh?: number[];  // BEHAVIORS index. 없으면 미실시 ([] = 관찰했고 해당 없음)
}

export const taken = (a: Answer[]) => a.some(v => v != null);

const sum = (a: Answer[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);

export function phqBand(score: number) {
  return score <= 4 ? '최소' : score <= 9 ? '경도' : score <= 14 ? '중등도' : score <= 19 ? '중등도-고도' : '고도';
}
export function gadBand(score: number) {
  return score <= 4 ? '최소' : score <= 9 ? '경도' : score <= 14 ? '중등도' : '고도';
}

export function hasRisk(c: CaseInput) {
  return (c.phq9[8] ?? 0) > 0 || !!c.beh?.includes(RISK_BEHAVIOR_INDEX);
}

export type Signals = Record<Dim, Partial<Record<Source, number>>>;

export function signals(c: CaseInput): Signals {
  const s = Object.fromEntries(Object.keys(DIMS).map(d => [d, {}])) as Signals;
  // 실시하지 않은 검사는 0점이 아니라 '자료 없음'
  if (taken(c.phq9)) {
    s.dep.scale = Math.min(1, sum(c.phq9) / 15);
    s.risk.scale = (c.phq9[8] ?? 0) > 0 ? 1 : 0;
  }
  if (taken(c.gad7)) s.anx.scale = Math.min(1, sum(c.gad7) / 15);

  const checklist = (picked: number[] | undefined, items: [string, Dim][], k: Source) => {
    if (!picked) return;
    for (const d of Object.keys(DIMS) as Dim[]) {
      if (!items.some(x => x[1] === d)) continue;
      const n = picked.filter(i => items[i]?.[1] === d).length;
      s[d][k] = Math.min(1, n * 0.5);
    }
  };
  checklist(c.beh, BEHAVIORS, 'beh');
  checklist(c.draw, DRAW_FEATURES, 'draw');

  for (const d of Object.keys(DIMS) as Dim[]) {
    const answered = SCT.map((q, i) => [q[1], c.sct[i]] as const).filter(([x, r]) => x === d && r?.text.trim());
    if (answered.length) s[d].sct = answered.filter(([, r]) => r!.valence < 0).length / answered.length;
  }
  return s;
}

export interface DimSummary { dim: Dim; weighted: number; converging: number; status: '작업가설' | '단일 출처' | '없음' }

export function synthesize(c: CaseInput, w = DEFAULT_WEIGHTS): DimSummary[] {
  const s = signals(c);
  return (Object.keys(DIMS) as Dim[]).map(dim => {
    let sw = 0, sv = 0, converging = 0;
    for (const [k, v] of Object.entries(s[dim]) as [Source, number][]) {
      sw += w[k]; sv += w[k] * v;
      if (v >= SIGNAL_THRESHOLD) converging++;
    }
    const status = converging >= CONVERGENCE_MIN ? '작업가설' : converging ? '단일 출처' : '없음';
    return { dim, weighted: sw ? Math.round((sv / sw) * 100) : 0, converging, status };
  });
}

export const scores = (c: CaseInput) => ({ phq9: sum(c.phq9), gad7: sum(c.gad7) });
