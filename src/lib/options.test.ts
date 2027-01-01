import { describe, expect, it } from 'vitest';
import raw from '../data/cards.json';
import { pickLabel, payTotal, usageOf } from './calc';
import { fromCatalog, type CatalogCard } from './catalog';
import { benefitIndex, byCategory, CATEGORIES, categoryOf } from './category';
import { matchesEntry, ownedKeys, refOf, refreshCards, switchVariant, uniqueId, variantSummary } from './options';
import { benefitToSave } from './txSave';
import type { BenefitRule, Card, Transaction } from './types';

const catalog = raw as unknown as CatalogCard[];
const flat = fromCatalog(catalog);
const index = benefitIndex(catalog);
const entry = (id: string) => catalog.find((c) => c.id === id)!;
/** 옵션 정보를 저장하기 전에 추가한 카드 모양 */
const legacy = (id: string): Card => {
  const { catalogId: _c, variantKey: _v, ...card } = JSON.parse(JSON.stringify(flat.find((x) => x.id === id)!)) as Card;
  card.benefits.forEach((b) => delete b.category);
  return card;
};
const tx = (o: Partial<Transaction>): Transaction => ({
  id: 'x', cardId: 'c', kind: 'spend', date: '2026-12-01', amount: 10000, merchant: '', benefitId: null,
  benefitAmount: 0, autoAmount: 0, countsSpend: false, exclusion: null, createdAt: 0, ...o,
});

describe('옵션 묶기', () => {
  it('옵션명으로도 검색된다', () => {
    expect(matchesEntry(entry('kb-youth-club'), 'b팩')).toBe(true);
    expect(matchesEntry(entry('tossbank-check'), '오프라인')).toBe(true);
    expect(matchesEntry(entry('mg-the-naeun'), 'B팩')).toBe(false);
  });
  it('기존 카드도 보유 옵션을 알아본다', () => {
    expect([...ownedKeys([legacy('kb-youth-club-A')], catalog, entry('kb-youth-club'))]).toEqual(['A']);
    expect(refOf({ ...legacy('kb-youth-club-A'), id: 'custom_1' }, catalog)).toBeNull();
  });
  it('이름·카드사와 옵션명을 함께 검색한다', () => {
    expect(matchesEntry(entry('tossbank-check'), '토스뱅크 오프라인')).toBe(true);
    expect(matchesEntry(entry('kb-youth-club'), 'KB국민카드 B팩')).toBe(true);
    expect(matchesEntry(entry('kb-youth-club'), 'Youth B팩')).toBe(true);
  });
  it('모든 옵션에 서로 다른 요약이 있다', () => {
    catalog.filter((c) => c.variants.length > 1).forEach((c) => {
      const lines = c.variants.map((v) => variantSummary(c, v.key));
      expect(lines.every(Boolean)).toBe(true);
      expect(new Set(lines).size, c.id).toBe(lines.length);
    });
  });
});

describe('옵션 변경', () => {
  const own: BenefitRule = { id: 'b_mine', group: 'pack', name: '빵집', type: 'rate', rate: 0.1, limit: 1000, note: '', keywords: [] };
  const before: Card = { ...legacy('kb-youth-club-A'), order: 3, name: '내 별명', short: '별명', themeCustom: true, target: 500000 };
  before.benefits = [...before.benefits, own];
  const after = switchVariant(before, entry('kb-youth-club'), 'B');

  it('혜택만 바꾸고 id·순서·색·이름·직접 고친 값은 둔다', () => {
    expect(after).toMatchObject({ id: before.id, order: 3, name: '내 별명', short: '별명', theme: before.theme, themeCustom: true, target: 500000, variantKey: 'B', tag: 'B팩' });
    expect(after.benefits.some((b) => b.id === 'kb-shop')).toBe(true);
    expect(after.benefits.some((b) => b.id === 'kb-a-ott')).toBe(false);
    expect(after.benefits.find((b) => b.id === 'b_mine')).toBeTruthy();
    expect(after.groups.some((g) => g.key === after.benefits.find((b) => b.id === 'b_mine')!.group)).toBe(true);
  });
  it('되돌리면 원래 혜택이 된다', () => {
    const back = switchVariant(after, entry('kb-youth-club'), 'A');
    expect(back.benefits.map((b) => b.id).sort()).toEqual(before.benefits.map((b) => b.id).sort());
  });
  it('바꾼 뒤 예전 옵션을 새로 추가해도 id 가 겹치지 않는다', () => {
    expect([...ownedKeys([after], catalog, entry('kb-youth-club'))]).toEqual(['B']);
    expect(uniqueId('kb-youth-club-A', [after])).toBe('kb-youth-club-A~2');
  });
  it('사라진 혜택의 기록은 한도 계산을 흐트리지 않는다', () => {
    const old = tx({ cardId: after.id, benefitId: 'kb-a-ott', benefitAmount: 3000 });
    expect(usageOf(after, 'kb-shop', '2026-12', [old]).used).toBe(0);
    expect(categoryOf(old, after, index)).toBe('subscription');
  });
});

describe('수정 없이 저장', () => {
  const t0 = tx({ cardId: 'c', benefitId: 'tt-coffee', benefitAmount: 5000, autoAmount: 5000 });
  const base = { t0, cardId: 'c', date: t0.date, amount: t0.amount, benefitId: t0.benefitId, override: '' };
  it('규칙이 달라져도 저장한 금액을 둔다', () => {
    expect(benefitToSave({ ...base, auto: 3000, hasBenefit: true })).toMatchObject({ benefitAmount: 5000, autoAmount: 5000 });
  });
  it('이전 옵션 혜택은 금액을 바꿔도 혜택액을 둔다', () => {
    expect(benefitToSave({ ...base, amount: 20000, auto: 0, hasBenefit: false }).benefitAmount).toBe(5000);
  });
  it('결제 금액을 바꾸면 다시 계산한다', () => {
    expect(benefitToSave({ ...base, amount: 20000, auto: 6000, hasBenefit: true }).benefitAmount).toBe(6000);
  });
});

describe('지출 분류', () => {
  it('모든 혜택에 15종 안의 분류가 있고 같은 id 는 분류가 같다', () => {
    catalog.forEach((c) => c.variants.forEach((v) => v.benefits.forEach((b) => {
      expect(CATEGORIES).toContain(b.category);
      expect(b.category).toBe(index[b.id].category);
    })));
    expect(CATEGORIES).toHaveLength(15);
  });
  it('혜택이 있으면 혜택 분류, 없으면 고른 분류', () => {
    const card = legacy('kb-youth-club-A');
    expect(categoryOf(tx({ benefitId: 'kb-coffee' }), card, index)).toBe('cafe');
    expect(categoryOf(tx({ benefitId: 'kb-coffee', categoryOverride: 'food' }), card, index)).toBe('food'); // 직접 고르면 그 분류
    expect(categoryOf(tx({ categoryOverride: 'food' }), card, index)).toBe('food');
    expect(categoryOf(tx({}), card, index)).toBe('general');
  });
  it('영역 합계는 전체와 같고 지출 없는 영역은 피킹률이 없다', () => {
    const list = [tx({ id: '1', categoryOverride: 'food' }), tx({ id: '2', benefitId: 'kb-coffee', benefitAmount: 500 }), tx({ id: '3', kind: 'benefit', amount: 0, benefitId: 'kb-a-ott', benefitAmount: 700 })];
    const rows = byCategory(list, [], index);
    expect(rows.reduce((s, r) => s + r.spend, 0)).toBe(payTotal(list));
    expect(rows.reduce((s, r) => s + r.benefit, 0)).toBe(1200);
    expect(pickLabel(rows.find((r) => r.category === 'subscription')!.txs)).toBe('—');
  });
});

describe('추가한 카드에 새 카드 정보 반영', () => {
  const old = (id: string): Card => {
    const c = JSON.parse(JSON.stringify(flat.find((x) => x.id === id)!)) as Card;
    c.verifiedAt = '2026-12-15';
    c.benefits.forEach((b) => { if (b.period) b.period = { end: '2026-12-31' }; });
    return c;
  };
  it('연장된 기간으로 바꾸고 직접 고친 내용은 남긴다', () => {
    const own = { ...old('kb-youth-club-B').benefits[0], id: 'b_own', name: '직접 추가' };
    const mine = { ...old('kb-youth-club-B'), name: '내 카드', target: 123000, order: 5, themeCustom: true, done: { 'kb-x': '2027-01' } };
    mine.benefits = [...mine.benefits, own];
    const [next] = refreshCards([mine], catalog);
    expect(new Set(next.benefits.flatMap((b) => b.period?.end ?? []))).toEqual(new Set(['2027-01-31']));
    expect(next).toMatchObject({ id: mine.id, name: '내 카드', target: 123000, order: 5, themeCustom: true, done: mine.done, variantKey: 'B', verifiedAt: '2027-01-01' });
    expect(next.benefits[next.benefits.length - 1]).toMatchObject({ id: 'b_own' });
    expect(refreshCards([next], catalog)[0]).toBe(next);
  });
  it('옵션 정보가 없던 예전 카드도 맞추고, 직접 만든 카드는 건드리지 않는다', () => {
    const before = { ...legacy('kbank-one-check-' + entry('kbank-one-check').variants[1].key), verifiedAt: '2026-12-19' };
    expect(refreshCards([before], catalog)[0]).toMatchObject({ variantKey: entry('kbank-one-check').variants[1].key, promoEnd: '2027-02-28' });
    const custom = { ...before, id: 'custom_1' };
    expect(refreshCards([custom], catalog)[0]).toBe(custom);
  });
});
