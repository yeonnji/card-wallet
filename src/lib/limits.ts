import { monthOf } from './calc';
import { shareOf } from './share';
import type { Card, Transaction } from './types';

/**
 * 카탈로그 안내 문구에만 있던 한도 규칙. (통합 한도, 건당·하루 최대 금액, 요일 조건)
 * 한도는 카탈로그와 같이 가장 낮은 실적 구간 기준이다.
 * 혜택 id 가 다른 카드와 겹치는 경우가 있어 카탈로그 카드 id 별로 적는다.
 */
type Rule = {
  /** 여러 혜택이 한도를 같이 쓰는 묶음 */
  pools?: { limit: number; ids: string[] }[];
  /** 한 번 결제에 받는 최대 금액 */
  perTx?: Record<string, number>;
  /** 하루에 받는 최대 금액 */
  perDayMax?: Record<string, number>;
};
const each = (ids: string[], v: number) => Object.fromEntries(ids.map((id) => [id, v]));
const NORI = ['coffee', 'mobile', 'culture', 'beauty', 'cvs', 'sub', 'delivery', 'tel', 'movie', 'park'];
const KBANK = ['kp-shopping', 'kp-delivery', 'kp-travel', 'kp-fuel', 'kp-dept'];
const WIBEE = ['wt-overseas', 'wt-pay', 'wt-shop', 'wt-siren', 'wt-delivery', 'wt-transit', 'wt-tel'];

export const RULES: Record<string, Rule> = {
  'shinhan-mrlife': { pools: [{ limit: 10000, ids: ['ml-time-day', 'ml-time-night'] }], perTx: { 'ml-time-day': 1000 } },
  'kb-my-wesh': { pools: [{ limit: 5000, ids: ['mw-delivery', 'mw-coffee'] }], perTx: each(['mw-kbpay', 'mw-food', 'mw-tel-ott'], 2500) },
  'kb-nori2-check': { pools: [{ limit: 20000, ids: [...NORI.map((k) => `n2-${k}`), 'n2-kbpay-on', 'n2-kbpay-off'] }] },
  'kb-nori2-check-global': { pools: [{ limit: 20000, ids: NORI.map((k) => `n2g-${k}`) }] },
  'nh-correct-flex': { pools: [
    { limit: 5000, ids: ['nh-stream', 'nh-delivery'] },
    { limit: 5000, ids: ['nh-transit', 'nh-tel'] },
    { limit: 5000, ids: ['nh-online', 'nh-cvs'] },
  ] },
  'shinhan-deep-on': {
    pools: [{ limit: 10000, ids: ['do-pay', 'do-delivery'] }, { limit: 10000, ids: ['do-cvs', 'do-living', 'do-coffee', 'do-monthly'] }],
    perTx: { 'do-pay': 5000, 'do-delivery': 5000 },
  },
  'shinhan-point-plan': { pools: [{ limit: 10000, ids: ['pp-base', 'pp-solpay', 'pp-abroad'] }] },
  'samsung-id-all-point': { pools: [{ limit: 5000, ids: ['iap-shopping', 'iap-life'] }] },
  'samsung-id-on': { pools: [{ limit: 10000, ids: ['io-transit', 'io-tel', 'io-stream'] }, { limit: 5000, ids: ['io-pay', 'io-abroad'] }] },
  'lotte-loca-likit-shop': { pools: [{ limit: 13000, ids: ['ls-online', 'ls-beauty', 'ls-cvs', 'ls-member'] }] },
  'lotte-loca-likit-eat': { pools: [{ limit: 13000, ids: ['le-restaurant', 'le-delivery', 'le-coffee', 'le-member'] }] },
  'lotte-loca-likit-play': { pools: [{ limit: 13000, ids: ['lp-fuel', 'lp-movie', 'lp-stream', 'lp-member'] }] },
  'woori-ten': { pools: [{ limit: 10000, ids: ['wt-coffee', 'wt-cvs', 'wt-transit', 'wt-tel', 'wt-overseas'] }, { limit: 10000, ids: ['wt-food', 'wt-pay'] }] },
  'hana-one-plus': { pools: [{ limit: 10000, ids: ['hp-online', 'hp-delivery'] }, { limit: 10000, ids: ['hp-coffee', 'hp-bakery'] }] },
  'nh-zgm-save-check': { pools: [{ limit: 3000, ids: ['zs-online', 'zs-cafe', 'zs-hnb'] }] },
  'nh-zgm-discount': {
    pools: [
      { limit: 40000, ids: ['zd-domestic', 'zd-nhpay', 'zd-overseas'] },
      { limit: 20000, ids: ['zd-bill', 'zd-tel', 'zd-fresh', 'zd-mart', 'zd-insure', 'zd-pet', 'zd-sub'] },
    ],
    perDayMax: each(['zd-domestic', 'zd-nhpay', 'zd-overseas'], 10000),
  },
  'nh-nh20-haebom-check': {
    pools: [{ limit: 7000, ids: ['nb-shop', 'nb-book', 'nb-cgv', 'nb-delivery', 'nb-app', 'nb-tel', 'nb-coffee', 'nb-gs25', 'nb-transit'] }],
    perTx: { 'nb-shop': 2500, 'nb-delivery': 1000, 'nb-gs25': 1000 },
  },
  'kbank-one-check': { perDayMax: { 'ko-more': 700 } },
  'kbank-plus-check': { pools: [{ limit: 10000, ids: KBANK }], perTx: each(KBANK, 1000) },
  'bc-paybook': { pools: [{ limit: 13000, ids: ['pb-complex', 'pb-fashion', 'pb-life'] }] },
  'bc-paybook-money-check': { pools: [{ limit: 10000, ids: ['pm-super', 'pm-special', 'pm-standard'] }] },
  'ibk-daily-joy-check': { pools: [{ limit: 5000, ids: ['ic-movie', 'ic-coffee', 'ic-transit', 'ic-social', 'ic-life'] }] },
  'shinhan-cheoeum': { pools: [{ limit: 5000, ids: ['ch-tel', 'ch-ott', 'ch-membership'] }], perTx: { 'ch-today': 500, 'ch-daily': 2500, 'ch-tel': 3000 }, perDayMax: { 'ch-today': 1000 } },
  'shinhan-bbig': { pools: [{ limit: 5000, ids: ['bb-coffee', 'bb-cvs', 'bb-dept', 'bb-tel'] }], perTx: { 'bb-coffee': 1000, 'bb-cvs': 500, 'bb-tel': 2500 } },
  'woori-jeongseok2-shopping-plus': { pools: [{ limit: 4000, ids: ['ws-online', 'ws-pay'] }], perTx: { 'ws-pay': 2500, 'ws-offline': 5000, 'ws-coffee': 1000 } },
  'woori-wibee-travel-check': { pools: [{ limit: 10000, ids: WIBEE }], perTx: each(WIBEE, 1000) },
  'hana-narasaran-check': {
    pools: [{ limit: 5000, ids: ['nr-transit', 'nr-conde', 'nr-starbucks', 'nr-restaurant', 'nr-fastfood', 'nr-exam', 'nr-regional'] }],
    perDayMax: { 'nr-px-low': 5000, 'nr-px-high': 20000, 'nr-coupang': 1000 },
  },
  'kakao-the-check': {
    pools: [{ limit: 20000, ids: ['kt-anywhere', 'kt-steal', 'kt-tax'] }],
    perDayMax: each(['kt-anywhere', 'kt-steal', 'kt-tax'], 1000),
  },
};

/** 카드별 규칙 표에서 이 카드의 이름을 찾는다 */
export function catalogKey(card: Card, table: Record<string, unknown>): string {
  if (card.catalogId) return card.catalogId;
  // 카탈로그 정보를 저장하기 전에 추가한 카드. 위 카드 중 옵션이 있는 것은 id 뒤에 옵션이 붙는다
  return Object.keys(table).filter((k) => card.id === k || card.id.startsWith(`${k}-`)).sort((a, b) => b.length - a.length)[0] ?? '';
}
const ruleOf = (card: Card): Rule | undefined => RULES[catalogKey(card, RULES)];

const got = (txs: Transaction[], ids: string[]) => Math.max(0, txs.reduce((s, t) => s + ids.reduce((n, id) => n + shareOf(t, id), 0), 0));

/** 같이 쓰는 한도에서 남은 금액. 해당 없으면 Infinity */
export function poolLeft(card: Card, benefitId: string, month: string, txs: Transaction[], excludeTxId?: string): number {
  const pool = ruleOf(card)?.pools?.find((p) => p.ids.includes(benefitId));
  if (!pool) return Infinity;
  return Math.max(0, pool.limit - got(txs.filter((t) =>
    t.cardId === card.id && t.id !== excludeTxId && monthOf(t.date) === month), pool.ids));
}

export const perTxMax = (card: Card, benefitId: string): number => ruleOf(card)?.perTx?.[benefitId] ?? Infinity;

/** 하루 최대 금액에서 남은 금액. 하루 한도를 같이 쓰는 묶음은 함께 센다 */
export function dayLeft(card: Card, benefitId: string, date: string, txs: Transaction[], excludeTxId?: string): number {
  const rule = ruleOf(card);
  const max = rule?.perDayMax?.[benefitId];
  if (max === undefined) return Infinity;
  const ids = rule?.pools?.find((p) => p.ids.includes(benefitId))?.ids ?? [benefitId];
  return Math.max(0, max - got(txs.filter((t) => t.cardId === card.id && t.id !== excludeTxId && t.date === date), ids));
}
