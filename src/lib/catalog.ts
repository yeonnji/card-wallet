import type { BenefitRule, Card, Theme } from './types';

/** src/data/cards.json 의 형식 (카드 1장에 선택형 모드 variants 여러 개) */
export type CatalogCard = {
  id: string;
  rank: number;
  name: string;
  short: string;
  issuer: string;
  kind: Card['kind'];
  annualFee: string;
  verifiedAt: string;
  sourceUrl: string | null;
  gracePeriodFirstMonth: boolean;
  exclusions: string[];
  spendNote: string;
  theme: Theme;
  spendTiers: { minSpend: number; monthlyCap: number | null; label: string }[];
  variants: { key: string; label: string; groups: Card['groups']; benefits: BenefitRule[] }[];
};

/** 모드마다 카드 한 장으로 펼친다. 구간이 여러 개면 가장 낮은 구간 기준 */
export function fromCatalog(list: CatalogCard[]): Card[] {
  return list.flatMap((c) => c.variants.map((v) => {
    const multi = c.variants.length > 1;
    const ends = v.benefits.flatMap((b) => (b.period?.end ? [b.period.end] : [])).sort();
    const notes = [
      c.annualFee === 'unverified' ? '' : `연회비 ${c.annualFee}`,
      c.spendTiers.length > 1 ? `실적 구간 ${c.spendTiers.map((t) => t.label).join(', ')} (한도는 가장 낮은 구간 기준)` : '',
      c.gracePeriodFirstMonth ? '신규 발급 첫 달은 실적 유예' : '',
    ];
    return {
      id: multi ? `${c.id}-${v.key}` : c.id,
      order: c.rank,
      name: c.name,
      short: c.short,
      issuer: c.issuer,
      kind: c.kind,
      tag: multi ? v.label : undefined,
      catalogId: c.id,
      variantKey: v.key,
      target: c.spendTiers[0]?.minSpend ?? 0,
      promoEnd: ends[0],
      exclusions: c.exclusions,
      spendNote: c.spendNote,
      note: notes.filter(Boolean).join(' · '),
      theme: c.theme,
      groups: v.groups,
      benefits: v.benefits,
      verifiedAt: c.verifiedAt,
      sourceUrl: c.sourceUrl ?? undefined,
      unverified: !c.sourceUrl,
    };
  }));
}
