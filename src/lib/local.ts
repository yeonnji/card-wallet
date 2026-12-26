import { uid } from './store';
import type { BenefitRule, Card, Theme } from './types';

/** 지역화폐는 충전 인센티브를 결제 금액의 비율로 보고, 충전 한도만큼 쓸 때까지 혜택이 있다고 계산한다 */
export const localBenefit = (id: string, rate: number, chargeLimit: number): BenefitRule => ({
  id, group: 'main', category: 'all', name: '지역화폐 인센티브', type: 'rate', rate, limit: Math.round(chargeLimit * rate),
  note: `월 충전 한도 ${chargeLimit.toLocaleString('ko-KR')}원`, keywords: [],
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
