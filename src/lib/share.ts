import type { Transaction } from './types';

export const usesBenefit = (t: Transaction, benefitId: string) =>
  t.benefitId === benefitId || !!t.extras?.some((x) => x.benefitId === benefitId);

/** 한 결제에서 그 혜택으로 받은 몫 */
export function shareOf(t: Transaction, benefitId: string): number {
  const extra = t.extras?.find((x) => x.benefitId === benefitId);
  if (extra) return Number(extra.amount) || 0;
  if (t.benefitId !== benefitId) return 0;
  return (Number(t.benefitAmount) || 0) - (t.extras ?? []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
}

/** 그 혜택을 쓴 결제만 골라 benefitAmount 를 그 혜택의 몫으로 바꾼다 */
export const sharesOf = (txs: Transaction[], benefitId: string): Transaction[] =>
  txs.filter((t) => usesBenefit(t, benefitId)).map((t) => ({ ...t, benefitAmount: shareOf(t, benefitId) }));
