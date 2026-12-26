import list from '../data/local-currencies.json';
import { uid } from './store';
import { SWATCHES, themeOf } from './theme';
import type { BenefitRule, Card, Theme } from './types';

/** 지역화폐는 충전 인센티브를 결제 금액의 비율로 보고, 충전 한도만큼 쓸 때까지 혜택이 있다고 계산한다 */
export const localBenefit = (id: string, rate: number, chargeLimit: number): BenefitRule => ({
  id, group: 'main', category: 'all', name: '지역화폐 인센티브', type: 'rate', rate, limit: Math.round(chargeLimit * rate),
  note: `인센티브 적용 한도 월 ${chargeLimit.toLocaleString('ko-KR')}원`, keywords: [],
});

export const localCard = (name: string, rate: number, chargeLimit: number, theme: Theme): Card => ({
  id: uid('local'), order: 0, name, short: name.slice(0, 8), issuer: '지역화폐', kind: '지역화폐', target: 0, exclusions: [],
  spendNote: '', note: '지역화폐 가맹점에서만 쓸 수 있어요.', theme, chargeLimit,
  groups: [{ key: 'main', label: '혜택' }], benefits: [localBenefit(uid('b'), rate, chargeLimit)],
});

/** 인센티브율·충전 한도 수정. 혜택 id 를 유지해 결제 기록이 이어진다 */
export const updateLocal = (card: Card, rate: number, chargeLimit: number): Card => ({
  ...card, chargeLimit, benefits: card.benefits.map((b, i) => (i === 0 ? localBenefit(b.id, rate, chargeLimit) : b)),
});

/** 목록에서 고르는 지역화폐. 요율·한도는 자주 바뀌는 기본값이라 추가할 때와 추가한 뒤에 고칠 수 있다 */
export type LocalCurrency = { id: string; name: string; region: string; ratePct: number; chargeLimit: number; alias?: string; note?: string };
export const LOCAL_CURRENCIES = list as LocalCurrency[];
export const LOCAL_CHECKED = '2026년 12월';

/** 시·도별 묶음. '경기 수원' 은 '경기' 로 묶는다 */
export const LOCAL_REGIONS: { name: string; items: LocalCurrency[] }[] = [...new Set(LOCAL_CURRENCIES.map((l) => l.region.split(' ')[0]))]
  .map((name) => ({ name, items: LOCAL_CURRENCIES.filter((l) => l.region.split(' ')[0] === name) }));

export const localId = (l: LocalCurrency) => `local-${l.id}`;

export function matchesLocal(l: LocalCurrency, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
  const text = norm(`${l.name}${l.region}${l.alias ?? ''}지역화폐`);
  return query.split(/\s+/).every((w) => text.includes(norm(w)));
}

/** 결과가 많으면('지역화폐', '경기') 하나씩 늘어놓지 않고 시·도로 묶는다 */
export function searchLocal(query: string): { items: LocalCurrency[]; regions: typeof LOCAL_REGIONS } {
  const found = LOCAL_CURRENCIES.filter((l) => matchesLocal(l, query.trim()));
  if (found.length <= 8) return { items: found, regions: [] };
  return { items: [], regions: LOCAL_REGIONS.filter((r) => r.items.some((l) => found.includes(l))) };
}

/** id 를 고정해 같은 지역화폐를 두 번 추가하지 않게 한다 */
export function localFromList(l: LocalCurrency, rate: number, chargeLimit: number): Card {
  const id = localId(l);
  const card = localCard(l.name, rate, chargeLimit, themeOf(SWATCHES[LOCAL_CURRENCIES.indexOf(l) % SWATCHES.length]));
  return { ...card, id, note: [card.note, l.note].filter(Boolean).join(' '), benefits: [localBenefit(`${id}-incentive`, rate, chargeLimit)] };
}
