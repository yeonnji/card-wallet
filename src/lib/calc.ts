import type { BenefitRule, Card, Expected, Transaction } from './types';

export const monthOf = (iso: string) => String(iso || '').slice(0, 7);
const num = (v: unknown) => Number(v) || 0;
const sum = (txs: Transaction[], k: 'amount' | 'benefitAmount') => txs.reduce((s, t) => s + num(t[k]), 0);

/** 로컬 날짜 기준 YYYY-MM-DD (UTC 변환 금지) */
export function isoOf(d: Date): string {
  const p = (n: number) => (n < 10 ? '0' : '') + n;
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function monthTxs(cardId: string, month: string, txs: Transaction[]) {
  return txs.filter((t) => t.cardId === cardId && monthOf(t.date) === month);
}

/** 이번 달 실적: kind !== 'benefit' && countsSpend 인 거래의 amount 합 */
export function spendOf(card: Card, month: string, txs: Transaction[]): number {
  if (!card.target) return 0;
  return sum(
    monthTxs(card.id, month, txs).filter((t) => t.kind !== 'benefit' && t.countsSpend),
    'amount',
  );
}

const capOf = (b?: BenefitRule) => (b?.limit === null ? Infinity : num(b?.limit));

/** 혜택 사용량: benefitAmount 기준 (autoAmount 아님) */
export function usageOf(card: Card, benefitId: string, month: string, txs: Transaction[]) {
  const list = monthTxs(card.id, month, txs).filter((t) => t.benefitId === benefitId);
  const got = list.filter((t) => num(t.benefitAmount) > 0);
  const ben = card.benefits.find((b) => b.id === benefitId);
  const used = sum(list, 'benefitAmount');
  return { used, count: got.length, remaining: Math.max(0, capOf(ben) - used), list, got };
}

/** 카드의 실적 제외 항목이면 false. 실적 없는 카드(target 0)는 항상 false */
export function spendDefault(card: Card, exclusion: string | null): boolean {
  if (!card.target) return false;
  if (!exclusion) return true;
  return !card.exclusions.includes(exclusion);
}

export function expectedBenefit(
  card: Card,
  ben: BenefitRule,
  amount: number,
  date: string,
  allTxs: Transaction[],
  excludeTxId?: string,
): Expected {
  const m = monthOf(date);
  const mL = allTxs.filter(
    (t) => t.cardId === card.id && t.benefitId === ben.id && t.id !== excludeTxId && monthOf(t.date) === m,
  );
  const used = sum(mL, 'benefitAmount');
  const got = mL.filter((t) => num(t.benefitAmount) > 0);
  const limit = capOf(ben);
  const rem = Math.max(0, limit - used);
  const out: Expected = { amount: 0, raw: 0, reasons: [], limit, remaining: rem };

  if (ben.period?.end && date > ben.period.end) { out.reasons.push('프로모션 종료'); return out; }
  if (ben.minAmount && amount < ben.minAmount) { out.reasons.push(`${ben.minAmount.toLocaleString('ko-KR')}원 이상 결제해야 적용돼요`); return out; }
  if (rem <= 0) { out.reasons.push('월 한도 소진'); return out; }
  if (ben.perMonth && got.length >= ben.perMonth) { out.reasons.push('월 횟수 소진'); return out; }
  if (ben.perDay && got.filter((t) => t.date === date).length >= ben.perDay) {
    out.reasons.push('1일 횟수 소진');
    return out;
  }

  let raw = 0;
  if (ben.type === 'rate') raw = Math.floor(amount * num(ben.rate));
  else if (ben.type === 'fixed') raw = num(ben.amount);
  else {
    const tiers = [...(ben.tiers ?? [])].sort((a, b) => b.min - a.min);
    raw = tiers.find((t) => amount >= t.min)?.amount ?? 0;
  }
  if (raw <= 0) { out.reasons.push('이 결제엔 혜택이 없어요'); return out; }

  out.raw = raw;
  out.amount = Math.min(raw, rem);
  if (out.amount < raw) out.reasons.push(`한도 잔여분만 적용 (${rem.toLocaleString('ko-KR')}원)`);
  return out;
}

/** 소문자·공백 제거 후 2글자 이상 부분 일치 중 가장 긴 키워드의 혜택 */
export function matchBenefit(card: Card, merchant: string): BenefitRule | null {
  const q = String(merchant || '').toLowerCase().replace(/\s+/g, '');
  if (q.length < 2) return null;
  let best: BenefitRule | null = null;
  let bl = 0;
  for (const b of card.benefits) {
    for (const k of b.keywords) {
      const kk = k.toLowerCase().replace(/\s+/g, '');
      if (kk.length >= 2 && q.includes(kk) && kk.length > bl) { best = b; bl = kk.length; }
    }
  }
  return best;
}

export const fmt = (n: number) => Math.round(num(n)).toLocaleString('ko-KR');
export const won = (n: number) => `${fmt(n)}원`;

export function rateLabel(b: BenefitRule): string {
  if (b.type === 'rate') return `${Number((num(b.rate) * 100).toFixed(2))}%`;
  if (b.type === 'fixed') return won(num(b.amount));
  const t = b.tiers ?? [];
  if (t.length === 1) return won(t[0].amount);
  return t.map((x) => `${fmt(x.min)}+ ${fmt(x.amount)}`).join(' / ');
}

/** 한도가 있는 혜택의 월 한도 합 */
export const limitOf = (card: Card) => card.benefits.reduce((s, b) => s + num(b.limit), 0);

/** 한도 있는 혜택으로 받은 금액 (limitOf 와 비교할 때 사용) */
export const cappedUsed = (card: Card, month: string, txs: Transaction[]) =>
  card.benefits.filter((b) => b.limit !== null).reduce((s, b) => s + usageOf(card, b.id, month, txs).used, 0);

export function condLabel(b: BenefitRule): string {
  const p: string[] = [];
  if (b.minAmount) p.push(`건당 ${fmt(b.minAmount)}원+`);
  if (b.perDay) p.push(`1일 ${b.perDay}회`);
  if (b.perMonth) p.push(`월 ${b.perMonth}회`);
  if (b.period?.end) p.push('~' + b.period.end.slice(2).replace(/-/g, '.'));
  return p.join(' · ') || '제한 없음';
}

const WK = ['일', '월', '화', '수', '목', '금', '토'];
export function dayLabel(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WK[d.getDay()]})`;
}

export function promoDays(end: string | undefined, today: string): number | null {
  if (!end) return null;
  return Math.ceil((new Date(end + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / 86400000);
}
