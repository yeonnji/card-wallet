import { describe, expect, it } from 'vitest';
import cards from './fixtures.json';
import { expectedBenefit, isoOf, matchBenefit, spendDefault, spendOf, usageOf } from './calc';
import type { Card, Transaction } from './types';

const C = cards as unknown as Card[];
const kb = C.find((c) => c.id === 'kb-youth-b')!;
const mg = C.find((c) => c.id === 'mg-daon')!;
const ts = C.find((c) => c.id === 'toss-offline')!;
const ben = (c: Card, id: string) => c.benefits.find((b) => b.id === id)!;
const M = '2026-12';

let seq = 0;
function tx(p: Partial<Transaction> & Pick<Transaction, 'cardId' | 'date' | 'amount'>): Transaction {
  return {
    id: 't' + ++seq, kind: 'spend', merchant: '샘플', benefitId: null, benefitAmount: 0,
    autoAmount: 0, countsSpend: true, exclusion: null, createdAt: 0, ...p,
  };
}

// 샘플 데이터: 실제 결제 내역이 아님
const first = () =>
  tx({ id: 'a', cardId: 'mg-daon', date: '2026-12-10', amount: 15000, merchant: '스타벅스', benefitId: 'mg-cafe', benefitAmount: 3000 });

describe('Case 1: 한도 초과로 일부만 적립', () => {
  const txs = [first()];
  const e = expectedBenefit(mg, ben(mg, 'mg-cafe'), 20000, '2026-12-15', txs);
  it('raw 4000, 잔여 3000 → 3000', () => {
    expect(e.raw).toBe(4000);
    expect(e.remaining).toBe(3000);
    expect(e.amount).toBe(3000);
  });
  it('저장 후 사용량·실적', () => {
    const all = [...txs, tx({ cardId: 'mg-daon', date: '2026-12-15', amount: 20000, benefitId: 'mg-cafe', benefitAmount: e.amount })];
    const u = usageOf(mg, 'mg-cafe', M, all);
    expect([u.used, u.remaining, u.count]).toEqual([6000, 0, 2]);
    expect(spendOf(mg, M, all)).toBe(35000);
  });
});

describe('Case 2: 사용자 수정 금액 기준 차감', () => {
  it('benefitAmount(3000) 기준, autoAmount 무시', () => {
    const t = tx({ cardId: 'mg-daon', date: '2026-12-15', amount: 20000, benefitId: 'mg-cafe', benefitAmount: 3000, autoAmount: 4000 });
    expect(usageOf(mg, 'mg-cafe', M, [t]).remaining).toBe(3000);
  });
});

describe('Case 3: 혜택만 기록', () => {
  const b = tx({ cardId: 'kb-youth-b', kind: 'benefit', date: '2026-12-05', amount: 0, benefitId: 'kb-date', benefitAmount: 4000, countsSpend: false });
  it('실적 변동 없음, 사용량 4000/잔여 0/1회', () => {
    expect(spendOf(kb, M, [b])).toBe(0);
    const u = usageOf(kb, 'kb-date', M, [b]);
    expect([u.used, u.remaining, u.count]).toEqual([4000, 0, 1]);
  });
  it('같은 달 두 번째는 0원', () => {
    expect(expectedBenefit(kb, ben(kb, 'kb-date'), 30000, '2026-12-20', [b]).amount).toBe(0);
  });
});

describe('Case 4: 수정·삭제 시 재계산', () => {
  const second = tx({ id: 'b', cardId: 'mg-daon', date: '2026-12-15', amount: 20000, benefitId: 'mg-cafe', benefitAmount: 3000 });
  const all = [first(), second];
  it('삭제', () => {
    const rest = all.filter((t) => t.id !== 'a');
    expect(spendOf(mg, M, rest)).toBe(20000);
    expect(usageOf(mg, 'mg-cafe', M, rest).used).toBe(3000);
  });
  it('수정(10,000원/혜택 2,000원): 다른 거래는 재계산하지 않음', () => {
    const edited = all.map((t) => (t.id === 'a' ? { ...t, amount: 10000, benefitAmount: 2000 } : t));
    expect(spendOf(mg, M, edited)).toBe(30000);
    const u = usageOf(mg, 'mg-cafe', M, edited);
    expect(u.used).toBe(5000);
    expect(u.remaining).toBe(1000);
  });
  it('excludeTxId: 자기 자신 제외하고 예상 혜택 계산', () => {
    const e = expectedBenefit(mg, ben(mg, 'mg-cafe'), 10000, '2026-12-10', all, 'a');
    expect(e.remaining).toBe(3000);
    expect(e.amount).toBe(2000);
  });
});

describe('Case 5: 실적 제외', () => {
  it('카드 A는 상품권 제외, 카드 B는 국내 상품권도 실적', () => {
    expect(spendDefault(kb, '상품권·포인트리')).toBe(false);
    expect(spendDefault(mg, '상품권·포인트리')).toBe(true);
    expect(spendDefault(mg, '해외')).toBe(false);
    expect(spendDefault(ts, null)).toBe(false); // 실적 없는 카드
  });
  it('countsSpend=false 면 실적 +0', () => {
    const t = tx({ cardId: 'kb-youth-b', date: '2026-12-03', amount: 50000, exclusion: '상품권·포인트리', countsSpend: false });
    expect(spendOf(kb, M, [t])).toBe(0);
  });
});

describe('Case 6: 구간 정액 + 1일 횟수', () => {
  const cvs = ben(ts, 'ts-cvs');
  it('2,500원 → 0원, 횟수 미차감 / 1만원 → 500원 / 같은 날 재결제 0원', () => {
    const d = '2026-12-15';
    expect(expectedBenefit(ts, cvs, 2500, d, []).amount).toBe(0);
    const t1 = tx({ cardId: 'toss-offline', date: d, amount: 2500, benefitId: 'ts-cvs', benefitAmount: 0 });
    expect(usageOf(ts, 'ts-cvs', M, [t1]).count).toBe(0);
    const e = expectedBenefit(ts, cvs, 10000, d, [t1]);
    expect(e.amount).toBe(500);
    const t2 = tx({ cardId: 'toss-offline', date: d, amount: 10000, benefitId: 'ts-cvs', benefitAmount: 500 });
    expect(usageOf(ts, 'ts-cvs', M, [t1, t2]).count).toBe(1);
    expect(expectedBenefit(ts, cvs, 10000, d, [t1, t2]).amount).toBe(0);
  });
  it('3천~1만 미만은 100원', () => {
    expect(expectedBenefit(ts, cvs, 3000, '2026-12-15', []).amount).toBe(100);
  });
});

describe('기타 규칙', () => {
  it('두 카드 거래가 섞여도 카드별로 집계', () => {
    const all = [
      tx({ cardId: 'mg-daon', date: '2026-12-02', amount: 10000 }),
      tx({ cardId: 'kb-youth-b', date: '2026-12-02', amount: 7000 }),
    ];
    expect(spendOf(mg, M, all)).toBe(10000);
    expect(spendOf(kb, M, all)).toBe(7000);
  });
  it('월이 바뀌면 한도가 초기화됨', () => {
    expect(expectedBenefit(mg, ben(mg, 'mg-cafe'), 20000, '2027-01-05', [first()]).amount).toBe(4000);
  });
  it('프로모션 종료일 이후 0원', () => {
    expect(expectedBenefit(kb, ben(kb, 'kb-coffee'), 10000, '2027-01-02', []).reasons[0]).toBe('프로모션 종료');
  });
  it('가맹점 매칭: 가장 긴 키워드', () => {
    expect(matchBenefit(mg, '투썸 플레이스 강남')?.id).toBe('mg-cafe');
    expect(matchBenefit(kb, '쿠팡이츠')?.id).toBe('kb-delivery'); // '쿠팡' 보다 '쿠팡이츠'가 김
    expect(matchBenefit(kb, 'a')).toBeNull();
  });
  it('isoOf는 로컬 날짜 기준', () => {
    expect(isoOf(new Date(2026, 11, 5, 0, 30))).toBe('2026-12-05');
  });
});
