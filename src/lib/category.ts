import { payTotal } from './calc';
import type { CatalogCard } from './catalog';
import type { BenefitRule, Card, Category, Transaction } from './types';

export const CATEGORY_LABEL: Record<Category, string> = {
  cafe: '카페', convenience: '편의점', food: '음식·배달', transit: '교통·주유', telecom: '통신', subscription: '구독',
  shopping: '쇼핑', life: '생활', medical: '의료', culture: '문화', education: '교육', travel: '여행·해외',
  pay: '간편결제', all: '전 가맹점', general: '일반',
};
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
/** 일반 결제에서 고를 수 있는 분류 ('전 가맹점'은 혜택에만 쓴다) */
export const PAY_CATEGORIES: Category[] = ['general', ...CATEGORIES.filter((c) => c !== 'general' && c !== 'all')];

export type BenefitIndex = Record<string, { name: string; category: Category }>;

export function benefitIndex(catalog: CatalogCard[]): BenefitIndex {
  const index: BenefitIndex = {};
  catalog.forEach((c) => c.variants.forEach((v) => v.benefits.forEach((b) => {
    index[b.id] ??= { name: b.name, category: b.category ?? 'general' };
  })));
  return index;
}

// category 가 없는 예전 직접 추가 혜택은 이름으로 추정한다
const BY_NAME: [RegExp, Category][] = [
  [/카페|커피|스타벅스/, 'cafe'], [/편의점/, 'convenience'], [/배달|음식|외식|식당/, 'food'],
  [/교통|버스|지하철|택시|주유|충전/, 'transit'], [/통신/, 'telecom'], [/구독|ott|스트리밍/i, 'subscription'],
  [/쇼핑|마트|백화점/, 'shopping'], [/병원|약국|의료/, 'medical'], [/영화|공연|문화/, 'culture'],
  [/학원|서점|도서|교육/, 'education'], [/해외|여행|항공|숙박/, 'travel'], [/페이|간편결제/, 'pay'],
  [/공과금|관리비|보험|생활/, 'life'],
];
export const guessCategory = (name: string): Category => BY_NAME.find(([re]) => re.test(name))?.[1] ?? 'general';

export const categoryOfBenefit = (b: BenefitRule, index: BenefitIndex): Category =>
  b.category ?? index[b.id]?.category ?? guessCategory(b.name);

/** 직접 고른 분류가 먼저고, 없으면 혜택의 분류를 따른다 */
export function categoryOf(t: Transaction, card: Card | undefined, index: BenefitIndex): Category {
  if (t.categoryOverride) return t.categoryOverride;
  if (!t.benefitId) return 'general';
  const b = card?.benefits.find((x) => x.id === t.benefitId);
  return b ? categoryOfBenefit(b, index) : index[t.benefitId]?.category ?? 'general';
}

export type CategoryRow = { category: Category; txs: Transaction[]; spend: number; benefit: number };

/** 영역별 지출·혜택. 지출이 큰 순서 */
export function byCategory(txs: Transaction[], cards: Card[], index: BenefitIndex): CategoryRow[] {
  const groups = new Map<Category, Transaction[]>();
  txs.forEach((t) => {
    const key = categoryOf(t, cards.find((c) => c.id === t.cardId), index);
    groups.set(key, [...(groups.get(key) ?? []), t]);
  });
  return [...groups].map(([category, list]) => ({
    category, txs: list, spend: payTotal(list), benefit: list.reduce((s, t) => s + (Number(t.benefitAmount) || 0), 0),
  })).sort((a, b) => b.spend - a.spend || b.benefit - a.benefit);
}
