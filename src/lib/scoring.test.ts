import { describe, expect, it } from 'vitest';
import { gadBand, hasRisk, phqBand, synthesize, type CaseInput } from './scoring';

const empty = (): CaseInput => ({
  phq9: Array(9).fill(0), gad7: Array(7).fill(0),
  sct: Array(10).fill(0).map(() => ({ text: '', valence: 0 as const })), draw: [], beh: [],
});

describe('bands', () => {
  it('PHQ-9 절단점', () => {
    expect([4, 5, 10, 15, 20].map(phqBand)).toEqual(['최소', '경도', '중등도', '중등도-고도', '고도']);
  });
  it('GAD-7 절단점', () => {
    expect([4, 5, 10, 15].map(gadBand)).toEqual(['최소', '경도', '중등도', '고도']);
  });
});

describe('risk', () => {
  it('PHQ-9 9번 응답 시 위험', () => {
    const c = empty(); c.phq9[8] = 1;
    expect(hasRisk(c)).toBe(true);
  });
  it('자해 관련 행동관찰 시 위험', () => {
    const c = empty(); c.beh = [6];
    expect(hasRisk(c)).toBe(true);
  });
  it('없으면 false', () => expect(hasRisk(empty())).toBe(false));
});

describe('convergence', () => {
  it('실시하지 않은 검사는 0점이 아니라 자료 없음', () => {
    const c: CaseInput = { phq9: Array(9).fill(null), gad7: Array(7).fill(null), sct: [], beh: [1] };
    const dep = synthesize(c).find(x => x.dim === 'dep')!;
    expect(dep.weighted).toBe(50); // 행동관찰만으로 계산
  });
  it('단일 출처는 작업가설이 되지 않는다', () => {
    const c = empty(); c.draw = [3, 6]; // 그림만 우울 신호
    const dep = synthesize(c).find(x => x.dim === 'dep')!;
    expect(dep.status).toBe('단일 출처');
  });
  it('척도+행동 두 출처면 작업가설', () => {
    const c = empty(); c.phq9 = [2, 2, 2, 2, 1, 1, 1, 1, 0]; c.beh = [1, 2];
    const dep = synthesize(c).find(x => x.dim === 'dep')!;
    expect(dep.status).toBe('작업가설');
    expect(dep.converging).toBe(2);
  });
});
