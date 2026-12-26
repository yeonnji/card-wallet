import { describe, expect, it } from 'vitest';
import raw from '../data/cards.json';
import { expectedBenefit, usageOf } from './calc';
import { fromCatalog, type CatalogCard } from './catalog';
import { RULES } from './limits';
import { localCard, updateLocal } from './local';
import { matchScore, quickChips, recommend, SCORE, storesOf } from './recommend';
import type { BenefitRule, Card, Transaction } from './types';

const DAY = '2026-12-16'; // 수요일
const ben = (p: Partial<BenefitRule>): BenefitRule => ({ id: 'b', group: 'g', name: '카페', type: 'rate', rate: 0.1, limit: 5000, note: '', keywords: ['스타벅스', '커피'], ...p });
const card = (id: string, benefits: BenefitRule[], p: Partial<Card> = {}): Card =>
  ({ id, order: 1, name: id, short: id, issuer: '', kind: '체크', target: 0, exclusions: [], spendNote: '', note: '', groups: [], theme: {}, benefits, ...p }) as Card;
const tx = (cardId: string, benefitId: string, benefitAmount: number, p: Partial<Transaction> = {}): Transaction =>
  ({ id: `${cardId}${benefitId}${benefitAmount}${p.date ?? ''}`, cardId, kind: 'spend', date: '2026-12-10', amount: 10000, merchant: '', benefitId, benefitAmount, autoAmount: benefitAmount, countsSpend: true, exclusion: null, createdAt: 0, ...p });
const run = (cards: Card[], query: string, amount = 0, txs: Transaction[] = [], date = DAY) => recommend({ cards, txs, query, amount, date });
const catalog = fromCatalog(raw as unknown as CatalogCard[]);
const cat = (id: string) => catalog.find((c) => c.id === id)!;

describe('추천 순위', () => {
  it('비율이 높아도 한도가 거의 없으면 실제 금액이 큰 카드가 먼저다', () => {
    const high = card('high', [ben({ rate: 0.5, limit: 5000 })]);
    const low = card('low', [ben({ rate: 0.1, limit: 10000 })]);
    const used = [tx('high', 'b', 4500)];
    expect(run([high, low], '스타벅스', 30000).ranked.map((p) => p.card.id)).toEqual(['high', 'low']);
    const r = run([high, low], '스타벅스', 30000, used).ranked;
    expect(r.map((p) => [p.card.id, p.amount])).toEqual([['low', 3000], ['high', 500]]);
    expect(r[1].partial).toBe(true);
    expect(r[1].cautions).toContain('한도 잔여분만 적용 (500원)');
    expect(r[0].partial).toBe(false);
  });
  it('같은 카드에서는 더 정확히 맞는 혜택, 같으면 금액이 큰 혜택을 고른다', () => {
    const c = card('c', [ben({ id: 'all', name: '모든 가맹점', category: 'all', keywords: [], rate: 0.9, limit: null }), ben({ id: 'x', rate: 0.05 }), ben({ id: 'y', rate: 0.1 })]);
    expect(run([c], '스타벅스', 10000).ranked[0].benefit.id).toBe('y');
  });
  it('금액이 없으면 1만원이나 최소 결제 금액으로 계산하고 소진된 카드는 뺀다', () => {
    const a = card('a', [ben({ rate: 0.05 })]);
    const b = card('b', [ben({ rate: 0.1, minAmount: 20000 })]);
    const done = card('gone', [ben({ rate: 0.5, limit: 1000 })]);
    const r = run([a, b, done], '커피', 0, [tx('gone', 'b', 1000)]);
    expect(r.ranked.map((p) => [p.card.id, p.base, p.amount])).toEqual([['b', 20000, 2000], ['a', 10000, 500]]);
    expect(r.blocked.map((p) => p.card.id)).toEqual(['gone']);
  });
  it('혜택이 같으면 이번 달 실적이 덜 찬 카드가 먼저고, 혜택이 다르면 순서를 바꾸지 않는다', () => {
    const met = card('met', [ben({})], { target: 10000 });
    const need = card('need', [ben({})], { target: 50000, order: 2 });
    const free = card('free', [ben({ rate: 0.2 })], { order: 3 });
    const r = run([met, need, free], '스타벅스', 10000, [tx('met', 'x', 0), tx('need', 'x', 0)]).ranked;
    expect(r.map((p) => [p.card.id, p.spendLeft])).toEqual([['free', null], ['need', 40000], ['met', 0]]);
  });
  it('검색어가 없으면 추천하지 않는다', () => {
    expect(run([card('a', [ben({})])], '  ', 10000)).toEqual({ ranked: [], blocked: [], none: [] });
  });
});

describe('받을 수 없는 카드', () => {
  const reason = (b: Partial<BenefitRule>, amount: number, txs: Transaction[] = []) => {
    const r = run([card('c', [ben(b)])], '스타벅스', amount, txs);
    expect(r.ranked).toEqual([]);
    return r.blocked[0].blocked[0];
  };
  it('최소 금액, 월·하루 횟수, 한도, 종료일 사유를 알려 준다', () => {
    expect(reason({ minAmount: 10000 }, 9000)).toBe('10,000원 이상 결제해야 적용돼요');
    expect(reason({ perMonth: 1 }, 10000, [tx('c', 'b', 100)])).toBe('월 횟수 소진');
    expect(reason({ perDay: 1 }, 10000, [tx('c', 'b', 100, { date: DAY })])).toBe('1일 횟수 소진');
    expect(reason({ limit: 1000 }, 10000, [tx('c', 'b', 1000)])).toBe('월 한도 소진');
    expect(reason({ period: { end: '2026-12-15' } }, 10000)).toBe('프로모션 종료');
  });
  it('더 맞는 혜택이 소진되면 같은 카드의 다른 혜택과 이유를 함께 보여 준다', () => {
    const c = card('c', [ben({ limit: 1000 }), ben({ id: 'all', name: '모든 가맹점', category: 'all', keywords: [], rate: 0.01, limit: null })]);
    const p = run([c], '스타벅스', 10000, [tx('c', 'b', 1000)]).ranked[0];
    expect([p.benefit.id, p.amount]).toEqual(['all', 100]);
    expect(p.cautions).toContain('카페: 월 한도 소진');
  });
  it("'이번 달 완료' 혜택은 그 달에만 빠진다", () => {
    const c = card('c', [ben({})], { done: { b: '2026-12' } });
    expect(run([c], '스타벅스').ranked).toEqual([]);
    expect(run([c], '스타벅스').none).toHaveLength(1);
    expect(run([c], '스타벅스', 0, [], '2027-01-05').ranked).toHaveLength(1);
  });
  it('주말 전용 혜택은 평일에 추천하지 않는다', () => {
    const c = card('c', [ben({ id: 'ml-mart', name: '주말 할인마트', keywords: ['이마트'] })]);
    expect(run([c], '이마트').blocked[0].blocked[0]).toBe('주말·공휴일에만 적용돼요');
    expect(run([c], '이마트', 0, [], '2026-12-19').ranked).toHaveLength(1);
  });
});

describe('검색어 매칭', () => {
  const s = (keywords: string[], q: string, p: Partial<BenefitRule> = {}) => matchScore(ben({ name: '혜택', keywords, ...p }), q, []);
  it('정확 > 포함 > 같은 뜻 > 이름 > 안내문 순서다', () => {
    expect(s(['스타벅스'], '스타벅스')).toBe(SCORE.exact);
    expect(s(['스타벅스'], '스타벅스 강남점')).toBe(SCORE.include);
    expect(s(['스타벅스'], '스타벅')).toBe(SCORE.include);
    expect(s(['커피'], '카페')).toBe(SCORE.extra);
    expect(s(['배달의민족'], '배민')).toBe(SCORE.extra);
    expect(s([], '편의점', { name: '카페·편의점' })).toBe(SCORE.name);
    expect(s([], '올리브영', { note: '올리브영·다이소 5%' })).toBe(SCORE.note);
  });
  it('이름이 겹치는 다른 가맹점과 섞이지 않는다', () => {
    expect(s(['쿠팡'], '쿠팡이츠')).toBe(0);
    expect(s(['쿠팡이츠'], '쿠팡')).toBe(0);
    expect(s(['이마트'], '이마트24')).toBe(0);
    expect(s(['kt'], 'skt')).toBe(0);
    expect(s(['kt'], 'ktx')).toBe(0);
    expect(s(['네이버'], '네이버페이')).toBe(0);
    expect(s([], '쿠팡이츠', { note: '쿠팡 10% · 쿠팡이츠 제외' })).toBe(0);
  });
  it('다른 가맹점 전용 혜택과 멤버십 할인은 빼고, 안내가 열려 있으면 남긴다', () => {
    expect(s(['gs25', 'cu', '편의점'], '이마트24', { note: 'GS25·CU·세븐일레븐 5%' })).toBe(0);
    expect(s(['gs25', 'cu', '편의점'], '이마트24', { note: '편의점 업종 5%' })).toBe(SCORE.extra);
    expect(s(['커피'], '이디야', { note: '스타벅스 등 주요 커피전문점' })).toBe(SCORE.extra);
    expect(s([], '쿠팡', { name: '멤버십', note: '쿠팡 로켓와우 60%' })).toBe(0);
  });
  it('쿠팡이츠는 배달 혜택으로 찾는다', () => {
    expect(s(['배달'], '쿠팡이츠')).toBe(SCORE.extra);
  });
});

describe('통합·건당·하루 한도', () => {
  const day = (c: Card, id: string, amount: number, txs: Transaction[] = []) => expectedBenefit(c, c.benefits.find((b) => b.id === id)!, amount, DAY, txs);
  it('규칙에 적은 혜택 id 가 카탈로그에 모두 있다', () => {
    for (const [id, r] of Object.entries(RULES)) {
      const ids = new Set(catalog.filter((c) => c.catalogId === id).flatMap((c) => c.benefits.map((b) => b.id)));
      const used = [...(r.pools ?? []).flatMap((p) => p.ids), ...Object.keys(r.perTx ?? {}), ...Object.keys(r.perDayMax ?? {})];
      expect([id, used.filter((x) => !ids.has(x))]).toEqual([id, []]);
    }
  });
  it('같이 쓰는 한도는 다른 영역 사용액도 뺀다', () => {
    const c = cat('lotte-loca-likit-eat');
    const used = [tx(c.id, 'le-delivery', 12000)];
    expect(day(c, 'le-coffee', 10000, used)).toMatchObject({ amount: 1000, raw: 6000 });
    expect(usageOf(c, 'le-coffee', '2026-12', used).remaining).toBe(1000);
    const { catalogId: _, variantKey: __, ...legacy } = c;
    expect(day(legacy as Card, 'le-coffee', 10000, used).amount).toBe(1000);
  });
  it('건당 최대 금액을 넘지 않고, 이것은 한도 부족으로 보지 않는다', () => {
    const c = cat('woori-wibee-travel-check');
    expect(day(c, 'wt-shop', 50000)).toMatchObject({ amount: 1000, raw: 1000 });
    expect(run([c], '쿠팡', 50000).ranked[0].partial).toBe(false);
  });
  it('하루 한도는 다음 날 다시 찬다', () => {
    const c = cat('hana-narasaran-check');
    const used = [tx(c.id, 'nr-coupang', 1000, { date: DAY })];
    expect(day(c, 'nr-coupang', 10000, used)).toMatchObject({ amount: 0, reasons: ['하루 한도 소진'] });
    expect(expectedBenefit(c, c.benefits.find((b) => b.id === 'nr-coupang')!, 10000, '2026-12-17', used).amount).toBe(1000);
  });
});

describe('지역화폐', () => {
  const local = localCard('우리동네페이', 0.07, 500000, {} as Card['theme']);
  it('가맹점 어디서나 추천하되 온라인 전용 영역에서는 빠진다', () => {
    expect(run([local], '동네 식당', 20000).ranked[0].amount).toBe(1400);
    expect(run([local], '쿠팡', 20000).ranked).toEqual([]);
  });
  it('인센티브율을 바꿔도 혜택 id 가 유지된다', () => {
    const next = updateLocal(local, 0.1, 300000);
    expect(next.benefits[0]).toMatchObject({ id: local.benefits[0].id, rate: 0.1, limit: 30000 });
    expect(next.id).toBe(local.id);
  });
});

describe('빠른 선택 칩', () => {
  it('보유 카드 혜택에서 뽑고, 누르면 결과가 나온다', () => {
    for (const c of catalog) {
      for (const chip of quickChips([c], '2026-12')) {
        const r = run([c], chip, 0, [], '2026-12-19');
        expect([c.id, chip, r.ranked.length + r.blocked.length]).toEqual([c.id, chip, 1]);
      }
    }
  });
});

describe('추천 카드에 보여줄 정보', () => {
  it('안내문에서 적용 가맹점만 남긴다', () => {
    const of = (note: string) => storesOf(ben({ name: '혜택', note }));
    expect(of('스타벅스·메가커피')).toBe('스타벅스·메가커피');
    expect(of('무신사·29CM·11번가 5% · 월 1회 · 전월 30만원 이상')).toBe('무신사·29CM·11번가');
    expect(of('CGV·메가박스 온라인 예매 승인 건당 3,500원 · 1일 2회')).toBe('CGV·메가박스 온라인 예매 승인');
    expect(of('건당 2만원 이상 · 영역별 월 5,000원')).toBe('');
  });
  it('비슷한 영역 안내는 특정 가맹점을 찾을 때만 나온다', () => {
    const c = card('c', [ben({ keywords: ['커피'], note: '커피전문점 업종' })]);
    expect(run([c], '카페', 10000).ranked[0].cautions).toEqual([]);
    expect(run([c], '이디야', 10000).ranked[0].cautions[0]).toContain('비슷한 영역');
  });
  it('전월 실적 조건과 종료일은 주의사항에 넣지 않는다', () => {
    const c = card('c', [ben({ period: { end: '2026-12-31' } })], { target: 200000 });
    expect(run([c], '스타벅스', 10000).ranked[0].cautions).toEqual([]);
  });
});
