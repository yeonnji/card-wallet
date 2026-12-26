import { describe, expect, it } from 'vitest';
import { expectedBenefit } from './calc';
import { LOCAL_CURRENCIES, LOCAL_REGIONS, localFromList, matchesLocal, searchLocal, updateLocal } from './local';
import type { Transaction } from './types';

const find = (id: string) => LOCAL_CURRENCIES.find((l) => l.id === id)!;
const search = (q: string) => LOCAL_CURRENCIES.filter((l) => matchesLocal(l, q)).map((l) => l.id);

describe('지역화폐 목록', () => {
  it('id 가 겹치지 않고 요율과 한도가 정상 범위다', () => {
    expect(new Set(LOCAL_CURRENCIES.map((l) => l.id)).size).toBe(LOCAL_CURRENCIES.length);
    LOCAL_CURRENCIES.forEach((l) => {
      expect(l.ratePct, l.id).toBeGreaterThan(0);
      expect(l.ratePct, l.id).toBeLessThanOrEqual(20);
      expect(l.chargeLimit, l.id).toBeGreaterThanOrEqual(100000);
    });
  });
  it('시·도로 묶고 빠지는 항목이 없다', () => {
    expect(LOCAL_REGIONS.flatMap((r) => r.items)).toHaveLength(LOCAL_CURRENCIES.length);
    expect(LOCAL_REGIONS.find((r) => r.name === '경기')?.items).toHaveLength(31);
    expect(LOCAL_REGIONS.find((r) => r.name === '광주')?.items.map((l) => l.id)).toEqual(['gwangju']);
  });
  it('이름, 지역, 다른 이름으로 찾는다', () => {
    expect(search('수원')).toEqual(['suwon']);
    expect(search('돼지카드')).toEqual(['jeonju']);
    expect(search('광주')).toEqual(['gwangju', 'gwangju-gg']);
    expect(search('경기 지역화폐')).toHaveLength(31);
  });
  it('결과가 많은 검색은 시·도로 묶는다', () => {
    expect(searchLocal('지역화폐')).toMatchObject({ items: [] });
    expect(searchLocal('지역화폐').regions).toHaveLength(17);
    expect(searchLocal('경기').regions.map((r) => r.name)).toEqual(['경기']);
    expect(searchLocal('수원 지역화폐')).toMatchObject({ items: [{ id: 'suwon' }], regions: [] });
  });
  it('기본 요율로 추가하고, 나중에 고쳐도 기록이 이어진다', () => {
    const l = find('incheon');
    const card = localFromList(l, l.ratePct / 100, l.chargeLimit);
    expect(card).toMatchObject({ id: 'local-incheon', kind: '지역화폐', chargeLimit: 500000 });
    expect(expectedBenefit(card, card.benefits[0], 30000, '2026-12-26', []).amount).toBe(3000);
    const next = updateLocal(card, 0.05, 300000);
    const used: Transaction = { id: 't', cardId: card.id, kind: 'spend', date: '2026-12-01', amount: 280000, merchant: 'x', benefitId: card.benefits[0].id, benefitAmount: 14000, autoAmount: 14000, countsSpend: true, exclusion: null, createdAt: 1 };
    expect(expectedBenefit(next, next.benefits[0], 30000, '2026-12-26', [used]).amount).toBe(1000);
  });
});
