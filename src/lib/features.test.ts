import { describe, expect, it } from 'vitest';
import { monthDays, moveItem, pickLabel, pickRate, shiftMonth, swipeTo } from './calc';
import type { Transaction } from './types';

const tx = (o: Partial<Transaction>): Transaction => ({
  id: 'x', cardId: 'c', kind: 'spend', date: '2026-12-01', amount: 0, merchant: '', benefitId: null,
  benefitAmount: 0, autoAmount: 0, countsSpend: false, exclusion: null, createdAt: 0, ...o,
});

describe('피킹률', () => {
  it('실적 조건과 무관하게 받은 혜택 ÷ 결제 금액', () => {
    expect(pickRate([tx({ amount: 10000, benefitAmount: 80 })])).toBeCloseTo(0.8);
    expect(pickLabel([tx({ amount: 20000, benefitAmount: 1000 }), tx({ kind: 'benefit', benefitAmount: 1000 })])).toBe('10%');
  });
  it('결제가 없으면 표시하지 않는다', () => {
    expect(pickRate([])).toBeNull();
    expect(pickLabel([tx({ kind: 'benefit', benefitAmount: 500 })])).toBe('—');
  });
});

describe('스와이프', () => {
  it('왼쪽은 다음, 오른쪽은 이전, 끝에서는 멈춘다', () => {
    expect(swipeTo(0, 4, -100, 10)).toBe(1);
    expect(swipeTo(2, 4, 100, 10)).toBe(1);
    expect(swipeTo(0, 4, 100, 0)).toBe(0);
    expect(swipeTo(3, 4, -100, 0)).toBe(3);
  });
  it('짧거나 세로에 가까운 동작은 무시', () => {
    expect(swipeTo(1, 4, -40, 0)).toBe(1);
    expect(swipeTo(1, 4, -80, 70)).toBe(1);
  });
});

describe('달력', () => {
  it('요일에 맞춰 빈 칸을 두고 날짜를 채운다', () => {
    const d = monthDays('2026-12'); // 12월 1일은 화요일
    expect(d.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(d.filter(Boolean)).toHaveLength(31);
  });
  it('해를 넘겨 이동', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
});

describe('순서 바꾸기', () => {
  it('끌어온 자리로 옮기고 범위를 벗어나면 끝에 둔다', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c'], 0, 9)).toEqual(['b', 'c', 'a']);
  });
});
