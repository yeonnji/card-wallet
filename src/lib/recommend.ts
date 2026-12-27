import { expectedBenefit, monthOf, shiftMonth, spendOf, usageOf } from './calc';
import { recommendExtras, stackBenefit } from './stack';
import type { BenefitRule, Card, Transaction } from './types';

/* ---------- 검색어 ---------- */
const norm = (s: string) => s.toLowerCase().replace(/[\s'’]+/g, '');
const tokens = (s: string) => s.split(/[·,/()\s]+/).map(norm).filter((t) => t.length >= 2);

/** 같은 뜻으로 보는 말과 대표 가맹점. 첫 단어가 빠른 선택 칩의 이름이 된다 */
const GROUPS: { words: string[]; brands: string[]; online?: boolean }[] = [
  { words: ['카페', '커피', '커피전문점'], brands: ['스타벅스', '투썸플레이스', '투썸', '이디야', '메가커피', '컴포즈커피', '컴포즈', '빽다방', '할리스', '커피빈', '폴바셋', '블루보틀', '엔제리너스'] },
  { words: ['편의점'], brands: ['cu', 'gs25', '세븐일레븐', '이마트24'] },
  { words: ['배달', '배달앱', '딜리버리', '음식배달'], brands: ['배달의민족', '배민', '요기요', '쿠팡이츠', '땡겨요'] },
  { words: ['통신', '이동통신', '통신요금', '이동통신요금', '통신비'], brands: ['skt', 'kt', 'lgu', 'lgu+', '유플러스'], online: true },
  { words: ['대중교통', '교통', '버스', '지하철'], brands: ['티머니'] },
  { words: ['택시'], brands: ['카카오t', '카카오택시'] },
  { words: ['영화', '영화관'], brands: ['cgv', '롯데시네마', '메가박스'] },
  { words: ['ott', '스트리밍', '구독', '정기구독'], brands: ['넷플릭스', '유튜브프리미엄', '유튜브', '티빙', '디즈니플러스', '디즈니', '웨이브', '왓챠'], online: true },
  { words: ['온라인쇼핑', '쇼핑', '인터넷쇼핑', '온라인쇼핑몰', '인터넷쇼핑몰'], brands: ['쿠팡', '11번가', 'g마켓', '지마켓', '옥션', '네이버쇼핑', '무신사', '지그재그', '에이블리'], online: true },
  { words: ['대형마트', '마트', '할인점', '할인마트'], brands: ['이마트', '홈플러스', '롯데마트'] },
  { words: ['주유', '주유소'], brands: ['gs칼텍스', 'sk에너지', 's-oil', '현대오일뱅크'] },
  { words: ['음식점', '외식', '식당'], brands: [] },
  { words: ['간편결제', '페이'], brands: ['네이버페이', '카카오페이', '삼성페이', '페이코', '토스페이'] },
  { words: ['병원', '의료'], brands: [] },
  { words: ['약국'], brands: [] },
  { words: ['해외', '해외직구'], brands: [], online: true },
  { words: ['백화점'], brands: ['롯데백화점', '현대백화점', '신세계백화점'] },
  { words: ['학원'], brands: [] },
];
/** 사전에 없는 짧은 말이 긴 이름에 섞이지 않게 막는 이름 */
const OTHER = ['ktx', 'srt', '쿠팡플레이', '쿠팡와우', '네이버플러스', '네이버멤버십', '카카오뱅크'];
const ALIAS: Record<string, string[]> = { 배민: ['배달의민족'], 배달의민족: ['배민'], 투썸: ['투썸플레이스'], 투썸플레이스: ['투썸'], 유플러스: ['lgu', 'lgu+'], 지마켓: ['g마켓'], 유튜브프리미엄: ['유튜브'], 유튜브: ['유튜브프리미엄'] };

/** 영문·숫자 키워드는 단어가 끊기는 곳에서만 찾는다 (skt 안의 kt 방지) */
function contains(text: string, word: string): boolean {
  if (word.length < 2) return false;
  const alnum = (c: string | undefined) => !!c && /[a-z0-9]/.test(c);
  for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) {
    if (!(alnum(word[0]) && alnum(text[i - 1])) && !(alnum(word[word.length - 1]) && alnum(text[i + word.length]))) return true;
  }
  return false;
}

type Query = { q: string; known: boolean; valid: (word: string) => boolean; extra: Set<string>; online: boolean; siblings: Set<string> };

function parse(query: string, cards: Card[]): Query {
  const q = norm(query);
  const dict = new Set<string>(OTHER);
  GROUPS.forEach((g) => [...g.words, ...g.brands].forEach((w) => dict.add(w)));
  cards.forEach((c) => c.benefits.forEach((b) => b.keywords.forEach((k) => dict.add(norm(k)))));
  const inside = [...dict].filter((w) => contains(q, w));
  // 검색어 안의 더 긴 이름에 포함된 말은 버린다 (쿠팡이츠 안의 쿠팡, 이마트24 안의 이마트)
  const longest = inside.filter((w) => !inside.some((x) => x !== w && x.includes(w)));
  const extra = new Set<string>();
  const siblings = new Set<string>(); // 검색한 가맹점과 같은 업종의 다른 가맹점
  let online = false;
  longest.forEach((w) => {
    (ALIAS[w] ?? []).forEach((a) => extra.add(a));
    GROUPS.forEach((g) => {
      const word = g.words.includes(w);
      if (!word && !g.brands.includes(w)) return;
      g.words.forEach((x) => extra.add(x));
      g.brands.forEach((x) => (word ? extra : siblings).add(x));
      if (g.online) online = true;
    });
  });
  longest.forEach((w) => [w, ...(ALIAS[w] ?? [])].forEach((x) => siblings.delete(x)));
  longest.forEach((w) => extra.delete(w));
  const valid = (w: string) => contains(q, w) && !longest.some((x) => x !== w && x.includes(w));
  return { q, known: dict.has(q), valid, extra, online, siblings };
}

/* ---------- 매칭 ---------- */
/** 실제 결제 때 바로 받는 혜택이 아니어서 추천하지 않는 것 (연간 리워드, 즉시결제 등) */
const SKIP = new Set(['hx-yearly', 'tmp-reward', 'dn-instant', 'ch-immediate', 'kt-transit']);
const WEEKEND = new Set(['kb-weekend', 'ml-mart', 'pp-weekend']);
const WEEKDAY = new Set(['kb-weekday']);

const EVERYWHERE = /국내외.*가맹점|(모든|전|국내|일반|그 밖의) ?가맹점|온·오프라인 가맹점|어디서나|오프라인 결제/;
export const isEverywhere = (b: BenefitRule) =>
  b.category === 'all' ? !b.keywords.length || EVERYWHERE.test(b.name) : !b.keywords.length && EVERYWHERE.test(b.name);

export const SCORE = { exact: 100, include: 80, extra: 70, name: 60, extraName: 50, note: 30, everywhere: 10 };

function scoreOf(b: BenefitRule, query: Query): number {
  const { q, known, valid, extra, siblings } = query;
  const keys = b.keywords.map(norm);
  // 이미 아는 이름을 다 적었으면 더 긴 다른 이름과 섞지 않는다 (쿠팡 → 쿠팡이츠)
  const partial = (text: string) => !known && q.length >= 2 && text.includes(q);
  if (keys.includes(q)) return SCORE.exact;
  if (keys.some((k) => valid(k) || partial(k))) return SCORE.include;
  // '…제외' 같은 문구에 나온 가맹점은 대상이 아니다
  const segments = b.note.split(' · ');
  const note = segments.filter((s) => !/제외|불가|빠져/.test(s)).flatMap(tokens);
  if (segments.some((s) => /제외/.test(s) && tokens(s).includes(q))) return 0;
  const direct = (list: string[]) => list.some((n) => n === q || valid(n) || partial(n));
  // 안내문이 다른 가맹점 이름만 적어 둔 혜택은 같은 업종이어도 대상이 아니다 (이마트24 → CU·GS25 전용)
  const others = !direct(note) && !note.some((n) => extra.has(n) && !GROUPS.some((g) => g.words.includes(n)))
    && note.some((n) => siblings.has(n)) && !/ 등/.test(b.note);
  if (!others && keys.some((k) => extra.has(k))) return SCORE.extra;
  // 멤버십 구독료 할인은 그 쇼핑몰 결제와 다르다 (쿠팡 → 쿠팡 와우 멤버십)
  if (/멤버십/.test(b.name) && !/캐시백/.test(b.name) && !/멤버십|와우/.test(q)) return 0;
  const names = [norm(b.name), ...tokens(b.name)];
  if (!isEverywhere(b)) {
    if (direct(names)) return SCORE.name;
    if (!others && names.some((n) => extra.has(n))) return SCORE.extraName;
    if (direct(note)) return SCORE.note;
  }
  return isEverywhere(b) ? SCORE.everywhere : 0;
}

/** 검색어와 혜택이 맞는 정도. 0이면 해당 없음 */
export const matchScore = (b: BenefitRule, text: string, cards: Card[]): number => {
  const query = parse(text, cards);
  return query.q ? scoreOf(b, query) : 0;
};

/** 안내문에서 적용 가맹점만 꺼낸다. 실적·횟수·기간 같은 조건은 뺀다 */
export function storesOf(b: BenefitRule): string {
  if (isEverywhere(b)) return '';
  for (const part of b.note.split(' · ')) {
    const text = part
      .replace(/^전월 \S+ 이상 시 /, '')
      .replace(/(^|\s+)(건당|최대|영역별|최소|월 \d|일 \d|1일 |\d[\d,.]*(천|만|원|%|회)).*$/, '')
      .trim();
    if (!text || /실적|한도|제외|직접 입력|중복|입금|기준|건만|이번 달|까지$/.test(text.replace(/\(.*?\)/g, ''))) continue;
    return text === b.name ? '' : text;
  }
  return '';
}

/* ---------- 추천 ---------- */
export type Pick = {
  card: Card;
  benefit: BenefitRule;
  score: number;
  /** 계산에 쓴 결제 금액. 금액을 안 적었으면 기준 금액 */
  base: number;
  amount: number;
  /** 함께 받는 혜택. amount 에 이미 더해져 있다 */
  extras: { benefit: BenefitRule; amount: number }[];
  /** 이 결제 수단을 써야 extras 를 모두 받는다 */
  payWith?: string;
  partial: boolean;
  remaining: number;
  /** 이번 달 실적까지 남은 금액. 0이면 충족, 실적 조건이 없으면 null */
  spendLeft: number | null;
  cautions: string[];
  /** 받을 수 없는 이유. 비어 있으면 추천 대상 */
  blocked: string[];
};
export type Recommendation = { ranked: Pick[]; blocked: Pick[]; none: Card[] };

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;

export function recommend({ cards, txs, query, amount, date }: {
  cards: Card[]; txs: Transaction[]; query: string; amount: number; date: string;
}): Recommendation {
  const isWord = GROUPS.some((g) => g.words.includes(norm(query)));
  const out: Recommendation = { ranked: [], blocked: [], none: [] };
  const parsed = parse(query, cards);
  if (!parsed.q) return out;
  const month = monthOf(date);
  const dow = new Date(`${date}T00:00:00`).getDay();
  const weekend = dow === 0 || dow === 6;

  cards.forEach((card) => {
    const picks: Pick[] = [];
    const spendLeft = card.target > 0 ? Math.max(0, card.target - spendOf(card, month, txs)) : null;
    card.benefits.forEach((b) => {
      if (SKIP.has(b.id) || card.done?.[b.id] === month) return;
      if (card.kind === '지역화폐' && parsed.online) return;
      const score = scoreOf(b, parsed);
      if (!score) return;
      const base = amount > 0 ? amount : Math.max(10000, b.minAmount ?? 0);
      const e = expectedBenefit(card, b, base, date, txs);
      const wrongDay = (WEEKEND.has(b.id) && !weekend) ? '주말·공휴일에만 적용돼요' : (WEEKDAY.has(b.id) && weekend) ? '평일에만 적용돼요' : '';
      const ok = e.amount > 0 && !wrongDay;
      picks.push({
        card, benefit: b, score, base, amount: ok ? e.amount : 0, extras: [], partial: ok && e.amount < e.raw,
        remaining: usageOf(card, b.id, month, txs).remaining, spendLeft,
        cautions: ok ? e.reasons : [], blocked: ok ? [] : [wrongDay || e.reasons[0] || '이 결제엔 혜택이 없어요'],
      });
    });
    if (!picks.length) { out.none.push(card); return; }
    const byScore = [...picks].sort((a, b) => b.score - a.score || b.amount / b.base - a.amount / a.base);
    const best = byScore.find((p) => !p.blocked.length);
    if (!best) { out.blocked.push(byScore[0]); return; }

    const online = parsed.online || /배달|온라인|모바일|앱|공연/.test(best.benefit.name);
    const more = recommendExtras(card, best.benefit, query, online);
    const usable = more.ids.filter((id) => card.done?.[id] !== month);
    const stacked = stackBenefit(card, best.benefit, usable, best.base, date, txs);
    best.extras = stacked.extras.filter((x) => x.e.amount > 0).map((x) => ({ benefit: x.benefit, amount: x.e.amount }));
    best.amount = stacked.total;
    // 결제 수단이 필요한 혜택은 목록의 마지막에 있다
    if (more.payWith && best.extras.some((x) => x.benefit.id === more.ids[more.ids.length - 1])) best.payWith = more.payWith;

    // 더 잘 맞는 혜택이 막혀서 다른 혜택을 추천하는 경우 이유를 알려 준다
    const missed = byScore[0] !== best && byScore[0].score > best.score ? byScore[0] : null;
    if (missed) best.cautions.push(`${missed.benefit.name}: ${missed.blocked[0]}`);
    if (card.target > 0) {
      const last = shiftMonth(month, -1);
      const spent = spendOf(card, last, txs);
      const recorded = txs.some((t) => t.cardId === card.id && monthOf(t.date) === last);
      if (recorded && spent < card.target) best.cautions.push(`지난달 실적이 ${won(card.target - spent)} 부족해요 (기록 기준)`);
    }
    if (!isWord && (best.score === SCORE.extra || best.score === SCORE.extraName)) best.cautions.push('비슷한 영역으로 찾았어요. 대상 가맹점인지 확인해 주세요');
    out.ranked.push(best);
  });
  // 금액이 없으면 혜택마다 기준 금액이 다를 수 있어 비율로 비교한다
  // 혜택이 같으면 이번 달 실적을 더 채워야 하는 카드가 먼저다
  const needs = (p: Pick) => Number(!!p.spendLeft);
  out.ranked.sort((a, b) => (amount > 0 ? b.amount - a.amount : b.amount / b.base - a.amount / a.base) || needs(b) - needs(a) || b.score - a.score || a.card.order - b.card.order);
  out.blocked.sort((a, b) => b.score - a.score || a.card.order - b.card.order);
  return out;
}

/** 보유 카드 혜택에서 뽑은 빠른 선택 칩. 여러 카드에 있는 영역부터 */
export function quickChips(cards: Card[], month: string, max = 10): string[] {
  const count = new Map<string, number>();
  cards.forEach((c) => {
    const mine = new Set<string>();
    c.benefits.forEach((b) => {
      if (isEverywhere(b) || SKIP.has(b.id) || c.done?.[b.id] === month) return;
      const found = [...tokens(b.name), ...b.keywords.map(norm)]
        .map((t) => GROUPS.find((g) => g.words.includes(t) || g.brands.includes(t))?.words[0]).filter((x): x is string => !!x);
      if (found.length) found.forEach((x) => mine.add(x));
      else {
        const first = b.name.split(/[·,/()]/)[0].trim();
        if (first.length >= 2 && first.length <= 7) mine.add(first);
      }
    });
    mine.forEach((x) => count.set(x, (count.get(x) ?? 0) + 1));
  });
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, max).map(([x]) => (x === 'ott' ? 'OTT' : x));
}
