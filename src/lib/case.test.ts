import { describe, expect, it } from 'vitest';
import { nextCode, riskState, toCaseInput, type AssessmentRow } from './case';

const row = (type: AssessmentRow['type'], payload: AssessmentRow['payload'], held_on: string, created_at: string, risk_flag = false): AssessmentRow =>
  ({ type, payload, held_on, created_at, risk_flag });
const phq = (item9: number) => ({ answers: [0, 0, 0, 0, 0, 0, 0, 0, item9] });

describe('toCaseInput', () => {
  it('가장 최근 회기의 기록을 쓴다(늦게 입력한 지난 회기는 덮지 않는다)', () => {
    const input = toCaseInput([
      row('phq9', phq(0), '2026-12-10', '2026-12-10T01:00:00Z'),
      row('phq9', phq(2), '2026-12-01', '2026-12-12T01:00:00Z'),
    ]);
    expect(input.phq9[8]).toBe(0);
    expect(input.beh).toBe(undefined);
  });
});

describe('riskState', () => {
  const risky = row('phq9', phq(1), '2026-12-01', '2026-12-01T01:00:00Z', true);
  const calm = row('phq9', phq(0), '2026-12-08', '2026-12-08T01:00:00Z');

  it('안전평가 전에는 나중 검사가 0이어도 경고가 남는다', () => {
    expect(riskState([risky, calm], [])).toEqual({ needsSafety: true, warn: true });
  });
  it('안전평가를 남기고 최근 검사가 0이면 내려간다', () => {
    expect(riskState([risky, calm], [{ created_at: '2026-12-02T00:00:00Z' }])).toEqual({ needsSafety: false, warn: false });
  });
  it('최근 검사가 위험이면 안전평가 뒤에도 경고는 남는다', () => {
    expect(riskState([risky], [{ created_at: '2026-12-02T00:00:00Z' }])).toEqual({ needsSafety: false, warn: true });
  });
});

describe('nextCode', () => {
  it('그 해의 마지막 번호 다음', () => {
    expect(nextCode(['C-2026-002', 'C-2025-009', '기타'], 2026)).toBe('C-2026-003');
    expect(nextCode([], 2027)).toBe('C-2027-001');
  });
});
