import { rateLabel } from './calc';
import { fromCatalog, type CatalogCard } from './catalog';
import type { BenefitRule, Card } from './types';

/** 카드가 카탈로그의 어느 상품·옵션인지. 직접 만든 카드는 null */
export function refOf(card: Card, catalog: CatalogCard[]): { entry: CatalogCard; key: string } | null {
  if (card.catalogId) {
    const entry = catalog.find((c) => c.id === card.catalogId);
    return entry ? { entry, key: card.variantKey ?? entry.variants[0].key } : null;
  }
  // 옵션 정보를 저장하기 전에 추가한 카드는 id 가 카탈로그 id 와 정확히 같다
  for (const entry of catalog) {
    for (const v of entry.variants) {
      if (card.id === (entry.variants.length > 1 ? `${entry.id}-${v.key}` : entry.id)) return { entry, key: v.key };
    }
  }
  return null;
}

export function ownedKeys(owned: Card[], catalog: CatalogCard[], entry: CatalogCard): Set<string> {
  const keys = new Set<string>();
  owned.forEach((c) => {
    const r = refOf(c, catalog);
    if (r?.entry.id === entry.id) keys.add(r.key);
  });
  return keys;
}

export const variantCard = (entry: CatalogCard, key: string): Card | undefined =>
  fromCatalog([JSON.parse(JSON.stringify(entry)) as CatalogCard]).find((c) => c.variantKey === key);

/** 옵션을 바꾼 카드 id 가 새로 추가하는 카드와 겹치면 뒤에 번호를 붙인다 */
export function uniqueId(id: string, cards: Card[]): string {
  let next = id;
  for (let n = 2; cards.some((c) => c.id === next); n++) next = `${id}~${n}`;
  return next;
}

/** 검색어가 카드 이름·카드사·옵션명 중 하나에 들어 있는지 */
export function matchesEntry(entry: CatalogCard, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
  const words = query.split(/\s+/).filter(Boolean).map(norm);
  return entry.variants.some((v) => {
    const text = norm(entry.name + entry.short + entry.issuer + v.label);
    return text.includes(norm(query)) || words.every((w) => text.includes(w));
  });
}

const sig = (b: BenefitRule) => JSON.stringify([b.name, b.type, b.rate, b.amount, b.tiers, b.limit, b.minAmount, b.note]);
const headline = (b: BenefitRule) => JSON.stringify([b.name, b.type, b.rate, b.amount, b.tiers]);

/** 옵션 선택 화면에 보여 줄 한 줄 요약. 다른 옵션과 다른 혜택을 고른다 */
export function variantSummary(entry: CatalogCard, key: string): string {
  const v = entry.variants.find((x) => x.key === key);
  if (!v) return '';
  const others = entry.variants.filter((x) => x !== v);
  const distinct = v.benefits.filter((b) => !others.every((o) => o.benefits.some((x) => sig(x) === sig(b))));
  return (distinct.length ? distinct : v.benefits).slice(0, 2).map((b) => {
    // 이름과 비율이 같고 대상 가맹점만 다른 혜택은 안내 문구의 첫 부분으로 구분한다
    const ambiguous = others.some((o) => o.benefits.some((x) => headline(x) === headline(b) && sig(x) !== sig(b)));
    return ambiguous && b.note ? b.note.split(' · ')[0] : `${b.name} ${rateLabel(b)}`;
  }).join(' · ');
}

/**
 * 혜택 옵션 교체. 카드 id·순서·색·이름·카드사는 그대로 두고 혜택 규칙만 바꾼다.
 * 결제 기록은 건드리지 않는다.
 */
export function switchVariant(card: Card, entry: CatalogCard, key: string): Card {
  const next = variantCard(entry, key);
  if (!next) return card;
  const catalogIds = new Set(entry.variants.flatMap((v) => v.benefits.map((b) => b.id)));
  const groupKeys = new Set(next.groups.map((g) => g.key));
  // 사용자가 직접 추가한 혜택은 남긴다
  const own = card.benefits
    .filter((b) => !catalogIds.has(b.id))
    .map((b) => (groupKeys.has(b.group) ? b : { ...b, group: next.groups[0]?.key ?? 'base' }));
  const current = refOf(card, [entry]);
  const defaultTarget = current ? variantCard(entry, current.key)?.target : undefined;
  return {
    ...card,
    catalogId: entry.id,
    variantKey: key,
    tag: next.tag,
    // 실적 금액을 직접 고쳤다면 유지
    target: card.target === defaultTarget ? next.target : card.target,
    benefits: [...next.benefits, ...own],
    groups: next.groups.length ? next.groups : card.groups,
    exclusions: next.exclusions,
    spendNote: next.spendNote,
    note: next.note,
    promoEnd: next.promoEnd,
    verifiedAt: next.verifiedAt,
    sourceUrl: next.sourceUrl,
    unverified: next.unverified,
  };
}

/** 카드 목록이 새로 확인됐으면 이미 추가한 카드의 혜택도 맞춘다. 이름·색·순서·직접 추가한 혜택은 그대로 둔다 */
export function refreshCards(cards: Card[], catalog: CatalogCard[]): Card[] {
  return cards.map((card) => {
    const ref = refOf(card, catalog);
    if (!ref || !ref.entry.variants.some((v) => v.key === ref.key) || (card.verifiedAt ?? '') >= ref.entry.verifiedAt) return card;
    return switchVariant(card, ref.entry, ref.key);
  });
}
