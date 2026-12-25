import { describe, it, expect } from 'vitest';
import { cappedUsed, refundBenefit, spendOf, usageOf } from './calc';
import { benefitToSave, initialOverride } from './txSave';
import type { BenefitRule, Card, Transaction } from './types';

const cafe: BenefitRule = { id: 'cafe', group: 'base', name: '카페', type: 'rate', rate: 0.1, limit: 3000, note: '', keywords: [] };
const movie: BenefitRule = { ...cafe, id: 'movie', type: 'fixed', amount: 4000 };
const card = { id: 'c', target: 300000, benefits: [cafe, movie] } as unknown as Card;
const tx = (p: Partial<Transaction>): Transaction => ({
  id: 'x', cardId: 'c', kind: 'spend', date: '2026-12-10', amount: 20000, merchant: '', benefitId: 'cafe',
  benefitAmount: 2000, autoAmount: 2000, countsSpend: true, exclusion: null, createdAt: 0, ...p,
});
const paid = tx({ id: 'a' });
const back = tx({ id: 'b', amount: -5000, benefitAmount: -500, autoAmount: -500 });

describe('취소·환불', () => {
  it('실적과 혜택 사용량이 줄어든다', () => {
    expect(spendOf(card, '2026-12', [paid, back])).toBe(15000);
    expect(usageOf(card, 'cafe', '2026-12', [paid, back]).remaining).toBe(1500);
  });
  it('환불만 있는 달에도 남은 한도는 월 한도를 넘지 않는다', () => {
    expect(usageOf(card, 'cafe', '2026-12', [back]).remaining).toBe(3000);
    expect(cappedUsed(card, '2026-12', [back])).toBe(0);
  });
  it('한도를 넘게 쓴 결제는 넘는 만큼 취소해도 혜택이 그대로다', () => {
    const big = tx({ amount: 40000, benefitAmount: 3000 });
    expect(refundBenefit(card, cafe, -5000, '2026-12-11', [big]).amount).toBe(0);
    expect(refundBenefit(card, cafe, -20000, '2026-12-11', [big]).amount).toBe(-1000);
  });
  it('비율 혜택은 그달에 받은 만큼까지만 빼고, 정액은 직접 입력한다', () => {
    expect(refundBenefit(card, cafe, -5000, '2026-12-11', [paid]).amount).toBe(-500);
    expect(refundBenefit(card, cafe, -50000, '2026-12-11', [paid]).amount).toBe(-2000);
    expect(refundBenefit(card, cafe, -5000, '2027-01-02', [paid]).amount).toBe(0);
    expect(refundBenefit(card, movie, -5000, '2026-12-11', [paid]).amount).toBe(0);
  });
  it('직접 적은 금액은 음수로 저장되고 다시 저장해도 유지된다', () => {
    const t0 = tx({ amount: -5000, benefitAmount: -300, autoAmount: -500 });
    expect(initialOverride(t0)).toBe('300');
    const base = { t0, cardId: 'c', date: t0.date, amount: -5000, benefitId: 'cafe', auto: -500, hasBenefit: true };
    expect(benefitToSave({ ...base, override: '300' }).benefitAmount).toBe(-300);
    expect(benefitToSave({ ...base, override: '0' }).benefitAmount).toBe(0);
  });
  it('이전 옵션 기록을 환불로 바꾸면 혜택 부호도 바뀐다', () => {
    const t0 = tx({});
    expect(benefitToSave({ t0, cardId: 'c', date: t0.date, amount: -20000, benefitId: 'cafe', override: '', auto: 0, hasBenefit: false }).benefitAmount).toBe(-2000);
  });
});
