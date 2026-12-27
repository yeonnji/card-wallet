export type Theme = { c1: string; c2: string; d1: string; ink: string; sub: string; wire: string };

export type Category =
  | 'cafe' | 'convenience' | 'food' | 'transit' | 'telecom' | 'subscription' | 'shopping' | 'life'
  | 'medical' | 'culture' | 'education' | 'travel' | 'pay' | 'all' | 'general';

export type BenefitRule = {
  id: string;
  group: string;          // 카드 안의 묶음 (팩·프로모션)
  category?: Category;    // 지출 통계용 분류
  name: string;
  type: 'rate' | 'fixed' | 'tier';
  rate?: number;
  amount?: number;
  tiers?: { min: number; amount: number }[];
  limit: number | null;     // null: 한도 없음
  minAmount?: number;
  perDay?: number;
  perMonth?: number;
  period?: { end: string };
  note: string;
  keywords: string[];
};

export type Card = {
  id: string;
  order: number;
  name: string;
  short: string;
  issuer: string;
  kind: '체크' | '신용' | '지역화폐';
  /** 지역화폐: 한 달 충전 한도(원). 혜택 한도는 여기에 인센티브율을 곱한 값 */
  chargeLimit?: number;
  tag?: string;
  target: number;
  promoEnd?: string;
  exclusions: string[];
  spendNote: string;
  note: string;
  theme: Theme;
  /** 사용자가 직접 고른 색이면 true (카드사 로고 색 대신 이 색을 씀) */
  themeCustom?: boolean;
  groups: { key: string; label: string; sub?: string }[];
  benefits: BenefitRule[];
  /** 직접 '완료' 처리한 혜택: 혜택 id → 그 달(YYYY-MM). 다음 달에는 저절로 풀린다 */
  done?: Record<string, string>;
  catalogId?: string;
  variantKey?: string;         // 선택형 카드의 현재 옵션
  unverified?: boolean;        // true: 공식 상품설명서로 아직 확인 전
  verifiedAt?: string;
  sourceUrl?: string;
};

/** 한 결제에서 함께 받은 혜택의 몫 */
export type ExtraBenefit = { benefitId: string; amount: number };

export type Transaction = {
  id: string;
  cardId: string;
  kind?: 'spend' | 'benefit';
  date: string;
  amount: number;
  merchant: string;
  benefitId: string | null;
  benefitAmount: number;       // 함께 받은 혜택까지 더한 금액
  extras?: ExtraBenefit[];     // benefitId 와 함께 받은 혜택
  autoAmount: number;
  countsSpend: boolean;
  exclusion: string | null;
  note?: string;
  categoryOverride?: Category; // 직접 고른 지출 분류. 없으면 혜택의 분류를 따른다
  createdAt: number;
};

export type Expected = {
  amount: number;
  raw: number;
  reasons: string[];
  limit: number;
  remaining: number;
};
