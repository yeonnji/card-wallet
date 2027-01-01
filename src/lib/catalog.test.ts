import { describe, expect, it } from 'vitest';
import raw from '../data/cards.json';
import { expectedBenefit, limitOf, rateLabel, usageOf } from './calc';
import { fromCatalog, type CatalogCard } from './catalog';

const list = fromCatalog(raw as unknown as CatalogCard[]);

describe('카드 카탈로그', () => {
  it('71종을 모드별 94개로 펼치고 id가 겹치지 않는다', () => {
    expect(list).toHaveLength(94);
    expect(new Set(list.map((c) => c.id)).size).toBe(94);
  });
  it('모든 혜택에 지출 분류가 있다', () => {
    expect(list.flatMap((c) => c.benefits).filter((b) => !b.category)).toEqual([]);
  });
  it('한도 없는 혜택은 소진 처리하지 않는다', () => {
    const card = list.find((c) => c.benefits.some((b) => b.limit === null))!;
    const b = card.benefits.find((x) => x.limit === null)!;
    const r = expectedBenefit(card, b, 1_000_000, '2026-12-19', []);
    expect(r.amount).toBeGreaterThan(0);
    expect(r.amount).toBe(r.raw);
    expect(usageOf(card, b.id, '2026-12', []).remaining).toBe(Infinity);
    expect(Number.isFinite(limitOf(card))).toBe(true);
  });
  it('1% 미만 요율도 그대로 표시한다', () => {
    const b = list[0].benefits[0];
    expect(rateLabel({ ...b, type: 'rate', rate: 0.003 })).toBe('0.3%');
  });
});
