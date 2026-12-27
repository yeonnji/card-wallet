import type { Transaction } from './types';

type Input = {
  t0?: Transaction;
  cardId: string;
  date: string;
  amount: number;
  benefitId: string | null;
  override: string;       // '' 이면 자동
  auto: number;           // 지금 규칙으로 계산한 혜택
  hasBenefit: boolean;    // 고른 혜택이 지금 카드에 있는지
  sameExtras?: boolean;   // 함께 받는 혜택이 저장된 것과 같은지
};

/** 직접 입력칸의 처음 값 */
export const initialOverride = (t0?: Transaction) =>
  t0 && t0.benefitAmount !== t0.autoAmount ? String(Math.abs(t0.benefitAmount)) : '';

/**
 * 저장할 혜택 금액을 정한다.
 * kept: 예전에 저장한 값을 그대로 쓰는 경우 (다시 계산하지 않음)
 */
export function benefitToSave({ t0, cardId, date, amount, benefitId, override, auto, hasBenefit, sameExtras = true }: Input) {
  if (!benefitId) return { benefitAmount: 0, autoAmount: auto, kept: false };
  // 환불(음수 결제)의 혜택은 빠지는 금액. 입력칸에는 크기만 적는다
  const sign = (n: number) => (amount < 0 ? -Math.abs(n) : Math.abs(n)) || 0;
  const sameBenefit = !!t0 && t0.cardId === cardId && t0.benefitId === benefitId && sameExtras;
  const previous = sameBenefit && !hasBenefit;
  const unchanged = sameBenefit && t0!.date === date && t0!.amount === amount;
  if (override !== '') {
    return { benefitAmount: sign(Number(override) || 0), autoAmount: previous || unchanged ? t0!.autoAmount : auto, kept: false };
  }
  // 이전 옵션 혜택은 계산할 규칙이 없다. 바뀐 게 없는 기록도 옵션 규칙이 달라졌을 수 있어 그대로 둔다
  if (previous || (unchanged && initialOverride(t0) === '')) {
    return { benefitAmount: sign(t0!.benefitAmount), autoAmount: t0!.autoAmount, kept: true };
  }
  return { benefitAmount: auto, autoAmount: auto, kept: false };
}
