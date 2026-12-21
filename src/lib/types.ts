export type Theme = { c1: string; c2: string; d1: string; ink: string; sub: string; wire: string };

export type BenefitRule = {
  id: string;
  group: string;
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
  kind: '체크' | '신용';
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
  unverified?: boolean;        // true: 공식 상품설명서로 아직 확인 전
  verifiedAt?: string;
  sourceUrl?: string;
};

export type Transaction = {
  id: string;
  cardId: string;
  kind?: 'spend' | 'benefit';
  date: string;
  amount: number;
  merchant: string;
  benefitId: string | null;
  benefitAmount: number;
  autoAmount: number;
  countsSpend: boolean;
  exclusion: string | null;
  note?: string;
  createdAt: number;
};

export type Expected = {
  amount: number;
  raw: number;
  reasons: string[];
  limit: number;
  remaining: number;
};
