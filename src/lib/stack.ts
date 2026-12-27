import { expectedBenefit, refundBenefit } from './calc';
import { catalogKey } from './limits';
import type { BenefitRule, Card, Expected, ExtraBenefit, Transaction } from './types';

/**
 * 한 번 결제에 함께 받는 혜택. 카드사 안내에서 중복 적용을 확인한 것만 적는다.
 * 여기에 없으면 큰 혜택 하나만 받는 것으로 본다.
 */
type Stack = {
  /** 왼쪽 혜택과 오른쪽 혜택을 함께 받는다. 같은 쪽끼리는 함께 받지 않는다 */
  pair: [string[], string[]];
  /** 어떤 결제든 저절로 붙는 기본 혜택 */
  base?: string;
  /** 정해진 결제 수단을 써야 붙는 혜택 */
  pay?: Record<string, { label: string; when?: 'online' | 'offline'; only?: RegExp }>;
};
const ids = (prefix: string, names: string) => names.split(' ').map((n) => prefix + n);

export const STACKS: Record<string, Stack> = {
  'kb-toktok-my-point': { pair: [['tmp-base'], ['tmp-kbpay']], base: 'tmp-base', pay: { 'tmp-kbpay': { label: 'KB Pay' } } },
  'kb-my-wesh': { pair: [['mw-kbpay'], ids('mw-', 'food tel-ott delivery coffee taxi movie care')], pay: { 'mw-kbpay': { label: 'KB Pay' } } },
  'kb-nori2-check': {
    pair: [['n2-kbpay-on', 'n2-kbpay-off'], ids('n2-', 'coffee mobile culture beauty cvs sub delivery tel movie park')],
    pay: { 'n2-kbpay-on': { label: 'KB Pay', when: 'online' }, 'n2-kbpay-off': { label: 'KB Pay', when: 'offline' } },
  },
  'kb-chungchun-toktok': { pair: [['ctb-pay'], ids('ctb-', 'star burger transit')], pay: { 'ctb-pay': { label: '간편결제' } } },
  'kb-easy-pick': { pair: [['ep-kbpay'], ['ep-shop']], pay: { 'ep-kbpay': { label: 'KB Pay', only: /g마켓|지마켓|옥션|11번가/i } } },
  'kb-travelers-check': { pair: [['tr-kbpay'], ids('tr-', 'coffee bakery rail bus parking food')], pay: { 'tr-kbpay': { label: 'KB Pay' } } },
  'nh-correct-flex': { pair: [['nh-pay'], ids('nh-', 'coffee movie stream delivery transit tel online cvs')], pay: { 'nh-pay': { label: 'NH pay' } } },
  'woori-every-discount': { pair: [['wd-base'], ['wd-pay']], base: 'wd-base', pay: { 'wd-pay': { label: '온라인 간편결제', when: 'online' } } },
  'woori-jeongseok2-shopping-plus': { pair: [['ws-online'], ['ws-pay']], pay: { 'ws-pay': { label: '간편결제' } } },
  'shinhan-deep-on': { pair: [['do-delivery'], ['do-pay']], pay: { 'do-pay': { label: '간편결제' } } },
  'shinhan-point-plan': { pair: [['pp-base'], ['pp-solpay']], base: 'pp-base', pay: { 'pp-solpay': { label: '신한 SOL페이' } } },
  // 주유·통신·관리비 2.5%에는 기본 0.5%가 이미 들어 있어 5% 영역만 더해진다
  'samsung-id-all': { pair: [['ia-base'], ['ia-shopping']], base: 'ia-base' },
  'samsung-id-all-point': { pair: [['iap-base'], ['iap-shopping', 'iap-life']], base: 'iap-base' },
  'kbank-plus-check': { pair: [['kp-base'], ids('kp-', 'shopping delivery travel fuel dept')], base: 'kp-base' },
  'ibk-point-check': { pair: [['ip-base'], ['ip-coffee']], base: 'ip-base' },
};

const stackOf = (card: Card): Stack | undefined => STACKS[catalogKey(card, STACKS)];

export function canStack(card: Card, a: string, b: string): boolean {
  const p = stackOf(card)?.pair;
  return !!p && ((p[0].includes(a) && p[1].includes(b)) || (p[1].includes(a) && p[0].includes(b)));
}

/** 고른 혜택과 함께 받을 수 있는 혜택 */
export const stackable = (card: Card, benefitId: string | null): BenefitRule[] =>
  benefitId ? card.benefits.filter((b) => canStack(card, benefitId, b.id)) : [];

/** 함께 받는 혜택을 켜고 끈다. 서로 함께 받지 못하는 것은 하나만 남긴다 */
export const toggleExtra = (card: Card, list: string[], id: string): string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list.filter((x) => canStack(card, x, id)), id];

/** 처음에 켜 둘 혜택: 저절로 붙는 기본 혜택과 가맹점 칸에 이름을 적은 결제 수단 */
export function autoExtras(card: Card, benefitId: string | null, merchant: string): string[] {
  const base = stackOf(card)?.base;
  const text = merchant.toLowerCase().replace(/\s+/g, '');
  return stackable(card, benefitId)
    .filter((b) => b.id === base || b.keywords.some((k) => { const w = k.toLowerCase().replace(/\s+/g, ''); return w.length >= 2 && text.includes(w); }))
    .reduce<string[]>((list, b) => (list.every((x) => canStack(card, x, b.id)) ? [...list, b.id] : list), []);
}

/** 추천할 때 더할 혜택. 결제 수단을 바꿔야 붙는 혜택은 그 이름을 함께 돌려준다 */
export function recommendExtras(card: Card, main: BenefitRule, query: string, online: boolean): { ids: string[]; payWith?: string } {
  const s = stackOf(card);
  if (!s) return { ids: [] };
  const out = autoExtras(card, main.id, query);
  // 자동납부나 후불교통은 간편결제로 낼 수 없다
  const fixed = main.category === 'transit' || main.category === 'telecom' || /자동납부|자동이체|정기결제/.test(main.note);
  const pay = fixed ? undefined : stackable(card, main.id).find((b) => {
    const p = s.pay?.[b.id];
    return p && !out.includes(b.id) && out.every((x) => canStack(card, x, b.id))
      && (!p.when || (p.when === 'online') === online) && (!p.only || p.only.test(query));
  });
  return pay ? { ids: [...out, pay.id], payWith: s.pay![pay.id].label } : { ids: out };
}

export type StackResult = { total: number; main: Expected; extras: { benefit: BenefitRule; e: Expected }[] };

/** 고른 혜택과 함께 받는 혜택을 차례로 계산한다. 같이 쓰는 한도는 앞에서 쓴 만큼 줄어든다 */
export function stackBenefit(card: Card, main: BenefitRule, extraIds: string[], amount: number, date: string, txs: Transaction[], excludeTxId?: string): StackResult {
  const calc = amount < 0 ? refundBenefit : expectedBenefit;
  let list = excludeTxId ? txs.filter((t) => t.id !== excludeTxId) : txs;
  const run = (b: BenefitRule) => {
    const e = calc(card, b, amount, date, list);
    list = [...list, {
      id: `stack-${b.id}`, cardId: card.id, date, amount: 0, merchant: '', benefitId: b.id,
      benefitAmount: e.amount, autoAmount: e.amount, countsSpend: false, exclusion: null, createdAt: 0,
    }];
    return e;
  };
  const m = run(main);
  const extras = extraIds.map((id) => card.benefits.find((b) => b.id === id)).filter((b): b is BenefitRule => !!b)
    .map((benefit) => ({ benefit, e: run(benefit) }));
  return { total: m.amount + extras.reduce((s, x) => s + x.e.amount, 0), main: m, extras };
}

/** 실제 받은 금액(total)을 자동 계산 비율대로 나눠 함께 받은 혜택의 몫을 정한다 */
export function splitExtras(r: StackResult, total: number): ExtraBenefit[] {
  return r.extras.map(({ benefit, e }) => ({
    benefitId: benefit.id,
    amount: total === r.total ? e.amount : r.total ? Math.round((total * e.amount) / r.total) || 0 : 0,
  }));
}
