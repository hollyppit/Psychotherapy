// DB 의 평가 기록 → 채점 입력, 위험 상태. 판단하지 않고 모으기만 한다(원칙 1).
import { RISK_BEHAVIOR_INDEX, SCT } from '../data/instruments';
import { hasRisk, type Answer, type CaseInput } from './scoring';

export type AssessmentType = 'phq9' | 'gad7' | 'sct' | 'draw' | 'behavior';
export type SctItem = { text: string; valence: -1 | 0 | 1 };
// 체크 항목은 목록의 번호로 저장한다. instruments.ts 의 순서를 바꾸지 말고 뒤에만 추가할 것.
export type Payload = { answers?: Answer[]; items?: SctItem[]; picked?: number[] };

export interface AssessmentRow {
  type: AssessmentType | 'external';
  payload: Payload;
  risk_flag: boolean;
  created_at: string;
  held_on: string;
}

export function isRisk(type: AssessmentType, p: Payload) {
  if (type === 'phq9') return (p.answers?.[8] ?? 0) > 0;
  if (type === 'behavior') return !!p.picked?.includes(RISK_BEHAVIOR_INDEX);
  return false;
}

// 종류별로 가장 최근 회기(같은 날이면 나중에 저장한 것)의 기록을 쓴다
export function toCaseInput(rows: AssessmentRow[]): CaseInput {
  const sorted = [...rows].sort((a, b) => a.held_on.localeCompare(b.held_on) || a.created_at.localeCompare(b.created_at));
  const last = (t: AssessmentType) => sorted.filter(r => r.type === t).pop()?.payload;
  return {
    phq9: last('phq9')?.answers ?? Array<Answer>(9).fill(null),
    gad7: last('gad7')?.answers ?? Array<Answer>(7).fill(null),
    sct: last('sct')?.items ?? SCT.map(() => ({ text: '', valence: 0 as const })),
    draw: last('draw')?.picked,
    beh: last('behavior')?.picked,
  };
}

// 안전평가를 남기기 전의 위험 기록은, 나중 검사에서 0점이 나와도 경고를 내리지 않는다
export function riskState(rows: AssessmentRow[], safety: { created_at: string }[]) {
  const lastSafety = Math.max(0, ...safety.map(s => Date.parse(s.created_at)));
  const needsSafety = rows.some(r => r.risk_flag && Date.parse(r.created_at) > lastSafety);
  return { needsSafety, warn: needsSafety || hasRisk(toCaseInput(rows)) };
}

export function nextCode(codes: string[], year: number) {
  const re = new RegExp(`^C-${year}-(\\d+)$`);
  const n = Math.max(0, ...codes.map(c => Number(re.exec(c)?.[1] ?? 0)));
  return `C-${year}-${String(n + 1).padStart(3, '0')}`;
}

export function today(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
