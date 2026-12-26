import { dayLeft, perTxMax, poolLeft } from './limits';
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
  // 환불만 있는 달은 used 가 음수가 될 수 있다. 남은 한도가 월 한도를 넘지 않게 한다
  const remaining = Math.min(Math.max(0, capOf(ben) - Math.max(0, used)), poolLeft(card, benefitId, month, txs));
  return { used: Math.max(0, used), count: got.length, remaining, list, got };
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
  const monthRem = Math.min(Math.max(0, limit - Math.max(0, used)), poolLeft(card, ben.id, m, allTxs, excludeTxId));
  const rem = Math.min(monthRem, dayLeft(card, ben.id, date, allTxs, excludeTxId));
  const out: Expected = { amount: 0, raw: 0, reasons: [], limit, remaining: rem };

  if (ben.period?.end && date > ben.period.end) { out.reasons.push('프로모션 종료'); return out; }
  if (ben.minAmount && amount < ben.minAmount) { out.reasons.push(`${ben.minAmount.toLocaleString('ko-KR')}원 이상 결제해야 적용돼요`); return out; }
  if (rem <= 0) { out.reasons.push(monthRem <= 0 ? '월 한도 소진' : '하루 한도 소진'); return out; }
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

  const max = perTxMax(card, ben.id);
  if (raw > max) { raw = max; out.reasons.push(`건당 최대 ${max.toLocaleString('ko-KR')}원`); }
  out.raw = raw;
  out.amount = Math.min(raw, rem);
  if (out.amount < raw) out.reasons.push(`한도 잔여분만 적용 (${rem.toLocaleString('ko-KR')}원)`);
  return out;
}

/**
 * 환불·부분 취소 때 빠질 혜택(0 이하). 비율 혜택만 어림하고, 그달에 받은 금액보다 많이 빼지 않는다.
 * 정액 혜택은 남은 결제가 조건을 채우는지 알 수 없어 직접 입력한다.
 */
export function refundBenefit(card: Card, ben: BenefitRule, amount: number, date: string, allTxs: Transaction[], excludeTxId?: string): Expected {
  const list = monthTxs(card.id, monthOf(date), allTxs).filter((t) => t.benefitId === ben.id && t.id !== excludeTxId);
  const used = Math.max(0, sum(list, 'benefitAmount'));
  // 혜택 계산에 들어간 결제 금액. 한도를 넘게 쓴 달은 일부를 취소해도 혜택이 그대로일 수 있다
  const eligible = sum(list.filter((t) => t.amount < 0 || num(t.benefitAmount) > 0 || t.amount >= num(ben.minAmount)), 'amount');
  const limit = capOf(ben);
  const out: Expected = { amount: 0, raw: 0, reasons: [], limit, remaining: Math.max(0, limit - used) };
  if (ben.type !== 'rate') { out.reasons.push('정액 혜택이 취소됐다면 금액을 직접 입력해 주세요'); return out; }
  const raw = Math.floor(Math.abs(amount) * num(ben.rate));
  const after = Math.min(limit, Math.floor(Math.max(0, eligible - Math.abs(amount)) * num(ben.rate)));
  const back = Math.min(raw, Math.max(0, used - after));
  out.raw = -raw || 0;
  out.amount = -back || 0;
  if (!used) out.reasons.push('이 달에 이 혜택으로 받은 금액이 없어요');
  else if (back < raw) out.reasons.push(back === used ? `이 달에 받은 ${used.toLocaleString('ko-KR')}원까지만 빼요` : '월 한도를 넘게 쓴 금액은 빼지 않아요');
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
/** 혜택처럼 더해지는 금액 표시: +500, -500 */
export const signed = (n: number) => (n > 0 ? '+' : '') + fmt(n);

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

/** 해당 거래 목록의 결제 금액 합 (혜택만 기록한 건은 결제가 아니다) */
export const payTotal = (txs: Transaction[]) => sum(txs.filter((t) => t.kind !== 'benefit'), 'amount');

/** 피킹률(%) = 받은 혜택 ÷ 결제 금액. 결제가 없으면 null */
export function pickRate(txs: Transaction[]): number | null {
  const paid = payTotal(txs);
  return paid > 0 ? (sum(txs, 'benefitAmount') / paid) * 100 : null;
}
export const pickLabel = (txs: Transaction[]) => {
  const r = pickRate(txs);
  return r === null ? '—' : `${Number(r.toFixed(2))}%`;
};

/** 옆으로 민 거리로 이동할 탭 번호를 정한다. 세로 스크롤에 가까우면 그대로 */
export function swipeTo(index: number, count: number, dx: number, dy: number): number {
  if (Math.abs(dx) <= 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return index;
  return Math.min(count - 1, Math.max(0, index + (dx < 0 ? 1 : -1)));
}

/** 달력 한 달: 앞쪽 빈 칸(null) + 날짜(YYYY-MM-DD) */
export function monthDays(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number);
  const lead: null[] = Array(new Date(y, m - 1, 1).getDay()).fill(null);
  const days = new Date(y, m, 0).getDate();
  return [...lead, ...Array.from({ length: days }, (_, i) => isoOf(new Date(y, m - 1, i + 1)))];
}
export const shiftMonth = (month: string, step: number) => {
  const [y, m] = month.split('-').map(Number);
  return monthOf(isoOf(new Date(y, m - 1 + step, 1)));
};

/** from 위치의 항목을 to 위치로 옮긴 새 배열 */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(Math.max(0, Math.min(list.length - 1, to)), 0, ...next.splice(from, 1));
  return next;
}
