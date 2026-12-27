import { describe, it, expect } from 'vitest';
import catalogJson from '../data/cards.json';
import { usageOf } from './calc';
import { fromCatalog, type CatalogCard } from './catalog';
import { recommend } from './recommend';
import { autoExtras, splitExtras, stackable, stackBenefit, STACKS, toggleExtra } from './stack';
import type { Card, Transaction } from './types';

const CATALOG = catalogJson as unknown as CatalogCard[];
const ALL = fromCatalog(CATALOG);
const get = (id: string) => ALL.find((c) => (c.catalogId ?? c.id) === id || c.id === id) as Card;
const ben = (c: Card, id: string) => c.benefits.find((b) => b.id === id)!;
const day = '2026-12-10';
const tx = (p: Partial<Transaction>): Transaction => ({
  id: 'x', cardId: '', kind: 'spend', date: day, amount: 10000, merchant: '', benefitId: null,
  benefitAmount: 0, autoAmount: 0, countsSpend: true, exclusion: null, createdAt: 0, ...p,
});
const my = get('kb-toktok-my-point');

describe('함께 받는 혜택', () => {
  it('적어 둔 혜택 id 가 모두 카탈로그에 있다', () => {
    Object.entries(STACKS).forEach(([id, s]) => {
      const known = new Set(CATALOG.find((c) => c.id === id)!.variants.flatMap((v) => v.benefits.map((b) => b.id)));
      [...s.pair.flat(), ...(s.base ? [s.base] : []), ...Object.keys(s.pay ?? {})].forEach((b) => expect(known, `${id} ${b}`).toContain(b));
    });
  });
  it('톡톡 my point: KB Pay 5%와 기본 0.5%를 함께 받고 한도는 따로 센다', () => {
    expect(autoExtras(my, 'tmp-kbpay', '')).toEqual(['tmp-base']);
    const r = stackBenefit(my, ben(my, 'tmp-kbpay'), ['tmp-base'], 10000, day, []);
    expect(r.total).toBe(550);
    const saved = tx({ cardId: my.id, benefitId: 'tmp-kbpay', benefitAmount: 550, extras: splitExtras(r, 550) });
    expect(usageOf(my, 'tmp-kbpay', '2026-12', [saved]).used).toBe(500);
    expect(usageOf(my, 'tmp-base', '2026-12', [saved]).used).toBe(50);
  });
  it('KB Pay 한도를 다 써도 기본 적립은 받는다', () => {
    const used = tx({ cardId: my.id, benefitId: 'tmp-kbpay', benefitAmount: 10000 });
    expect(stackBenefit(my, ben(my, 'tmp-kbpay'), ['tmp-base'], 10000, day, [used]).total).toBe(50);
  });
  it('환불하면 두 혜택이 모두 빠진다', () => {
    const paid = tx({ cardId: my.id, benefitId: 'tmp-kbpay', benefitAmount: 550, extras: [{ benefitId: 'tmp-base', amount: 50 }] });
    expect(stackBenefit(my, ben(my, 'tmp-kbpay'), ['tmp-base'], -10000, day, [paid]).total).toBe(-550);
  });
  it('같이 쓰는 한도는 합쳐서 넘지 않는다', () => {
    const c = get('woori-jeongseok2-shopping-plus');
    expect(stackBenefit(c, ben(c, 'ws-online'), ['ws-pay'], 30000, day, []).total).toBe(4000);
  });
  it('직접 적은 금액은 계산 비율대로 나눈다', () => {
    const r = stackBenefit(my, ben(my, 'tmp-kbpay'), ['tmp-base'], 10000, day, []);
    expect(splitExtras(r, 1100)).toEqual([{ benefitId: 'tmp-base', amount: 100 }]);
  });
  it('결제 수단 혜택은 저절로 켜지 않고, 온라인·오프라인은 하나만 고른다', () => {
    const c = get('kb-nori2-check');
    expect(autoExtras(c, 'n2-beauty', '올리브영')).toEqual([]);
    expect(toggleExtra(c, ['n2-kbpay-on'], 'n2-kbpay-off')).toEqual(['n2-kbpay-off']);
  });
  it('중복되지 않는 카드와 영역에는 나오지 않는다', () => {
    expect(stackable(get('samsung-id-all'), 'ia-fuel')).toEqual([]);
    expect(stackable(get('samsung-id-simple'), 'ids-movie')).toEqual([]);
    expect(stackable(get('kakao-lotte'), 'kl-cvs')).toEqual([]);
  });
  it('추천에도 더해지고 필요한 결제 수단을 알려 준다', () => {
    const at = (c: Card, query: string) => recommend({ cards: [c], txs: [], query, amount: 10000, date: day }).ranked[0];
    expect(at(my, '스타벅스')).toMatchObject({ amount: 550, payWith: 'KB Pay' });
    expect(at(my, 'KB페이').amount).toBe(550);
    expect(at(my, 'KB페이').payWith).toBeUndefined();
    expect(at(get('kbank-plus-check'), '배민').amount).toBe(330);
    expect(at(get('kb-easy-pick'), '배민').payWith).toBeUndefined();
    expect(at(get('kb-easy-pick'), '11번가').amount).toBe(1000);
  });
});
