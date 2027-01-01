import { useEffect, useMemo, useRef, useState } from 'react';
import catalogJson from './data/cards.json';
import { type CatalogCard } from './lib/catalog';
import {
  cappedUsed, condLabel, dayLabel, signed, fmt, isoOf, limitOf, matchBenefit, monthOf, monthTxs, promoDays,
  monthDays, payTotal, pickLabel, rateLabel, shiftMonth, spendDefault, spendOf, swipeTo, usageOf, won,
} from './lib/calc';
import { emptyState, exportJSON, load, merge, sanitize, save, uid, type State } from './lib/store';
import type { BenefitRule, Card, Category, Transaction } from './lib/types';
import { SWATCHES, themeOf } from './lib/theme';
import IssuerThumb from './IssuerThumb';
import Sheet from './Sheet';
import { BenefitSheet, CategorySelect, DeleteModal, EditCardSheet, ManageSheet } from './CardSheets';
import { CatalogSheet, OptionSheet } from './OptionSheets';
import RecommendSheet from './RecommendSheet';
import { localCard } from './lib/local';
import { storesOf } from './lib/recommend';
import { usesBenefit } from './lib/share';
import { autoExtras, splitExtras, stackable, stackBenefit, toggleExtra } from './lib/stack';
import { benefitIndex, byCategory, CATEGORY_LABEL, categoryOf, categoryOfBenefit, guessCategory, PAY_CATEGORIES } from './lib/category';
import { refOf, refreshCards, switchVariant, uniqueId } from './lib/options';
import { benefitToSave, initialOverride } from './lib/txSave';

const CATALOG = catalogJson as unknown as CatalogCard[];
const BENEFITS = benefitIndex(CATALOG);
const fresh = (s: State): State => ({ ...s, cards: refreshCards(s.cards, CATALOG) });
type Tab = 'wallet' | 'calendar' | 'tx' | 'backup';
const TABS: [Tab, string][] = [['wallet', '지갑'], ['calendar', '달력'], ['tx', '결제'], ['backup', '백업']];
type PayInit = { tx?: Transaction; amount?: number; merchant?: string; cardId?: string; benefitId?: string; extraIds?: string[]; benefitOnly?: boolean; date?: string };
type SheetKind = 'recommend' | 'catalog' | 'custom' | 'manage' | 'option';
type Pending = { card: Card; from: 'manage' | 'edit' | 'detail' };

const sumBen = (txs: Transaction[]) => txs.reduce((s, t) => s + (Number(t.benefitAmount) || 0), 0);

export default function App() {
  const [state, setState] = useState<State>(() => fresh(load()));
  const [tab, setTab] = useState<Tab>('wallet');
  const [cardId, setCardId] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [benId, setBenId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [pay, setPay] = useState<PayInit | null>(null);
  const [toast, setToast] = useState('');
  const today = isoOf(new Date());
  const month = monthOf(today);

  useEffect(() => save(state), [state]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2100);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => { document.body.classList.toggle('noscroll', !!(sheet || pay || editId || benId || pending)); }, [sheet, pay, editId, benId, pending]);

  const cards = useMemo(() => [...state.cards].sort((a, b) => a.order - b.order), [state.cards]);
  const cur = cards.find((c) => c.id === cardId) ?? null;
  const editCard = cards.find((c) => c.id === editId) ?? null;
  const benCard = cards.find((c) => c.id === benId) ?? null;

  const addCard = (c: Card) => {
    setState((s) => ({ ...s, cards: [...s.cards, { ...c, id: uniqueId(c.id, s.cards), order: s.cards.length + 1 }] }));
    setSheet(null);
    setToast(`${c.short} 카드를 추가했어요`);
  };
  const askDelete = (id: string, from: Pending['from']) => {
    const card = state.cards.find((x) => x.id === id);
    if (card) setPending({ card, from });
  };
  const removeCard = (withTxs: boolean) => {
    if (!pending) return;
    const id = pending.card.id;
    setState((s) => ({ cards: s.cards.filter((c) => c.id !== id).map((c, i) => ({ ...c, order: i + 1 })), txs: withTxs ? s.txs.filter((t) => t.cardId !== id) : s.txs }));
    if (cardId === id) setCardId(null);
    if (filter === id) setFilter('all');
    if (editId === id) setEditId(null);
    setPending(null);
    setToast('카드를 삭제했어요');
  };
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    state.txs.forEach((t) => { m[t.cardId] = (m[t.cardId] || 0) + 1; });
    return m;
  }, [state.txs]);
  const saveCard = (next: Card) => {
    setState((s) => ({ ...s, cards: s.cards.map((c) => (c.id === next.id ? next : c)) }));
    setEditId(null);
    setToast('카드 정보를 저장했어요');
  };
  const changeOption = (key: string) => {
    const ref = cur && refOf(cur, CATALOG);
    if (!cur || !ref) return;
    const next = switchVariant(cur, ref.entry, key);
    setState((s) => ({ ...s, cards: s.cards.map((c) => (c.id === next.id ? next : c)) }));
    setSheet(null);
    setToast(`${next.tag} 옵션으로 바꿨어요`);
  };
  const toggleDone = (benefitId: string) => {
    if (!cur) return;
    const { [benefitId]: was, ...rest } = cur.done ?? {};
    const next = { ...cur, done: was === month ? rest : { ...rest, [benefitId]: month } };
    setState((s) => ({ ...s, cards: s.cards.map((c) => (c.id === next.id ? next : c)) }));
    setToast(was === month ? '완료를 취소했어요' : '완료 처리하고 아래로 내렸어요');
  };
  const addBenefits = (list: BenefitRule[]) => {
    const id = benId;
    setState((s) => ({ ...s, cards: s.cards.map((c) => (c.id === id ? { ...c, benefits: [...c.benefits, ...list.map((b) => ({ ...b, group: c.groups[0]?.key ?? 'base' }))], groups: c.groups.length ? c.groups : [{ key: 'base', label: '혜택' }] } : c)) }));
    setBenId(null);
    setToast('혜택을 추가했어요');
  };
  const saveTx = (t: Transaction, isNew: boolean) => {
    setState((s) => ({ ...s, txs: s.txs.some((x) => x.id === t.id) ? s.txs.map((x) => (x.id === t.id ? t : x)) : [...s.txs, t] }));
    setPay(null);
    setToast(isNew ? '기록했어요' : '수정했어요');
  };
  const delTx = (id: string) => {
    if (!confirm('이 기록을 삭제할까요? 실적과 한도가 다시 계산돼요.')) return;
    setState((s) => ({ ...s, txs: s.txs.filter((t) => t.id !== id) }));
    setPay(null);
    setToast('삭제했어요');
  };
  const go = (t: Tab) => { setTab(t); setCardId(null); window.scrollTo({ top: 0 }); };
  const openCard = (id: string) => { setCardId(id); window.scrollTo({ top: 0 }); };

  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const p = e.touches[0];
    // 가로로 움직이는 영역, 입력칸, 화면 가장자리(뒤로가기 제스처)에서 시작하면 무시
    const skip = !!cur || !!sheet || !!pay || e.touches.length > 1
      || (e.target as HTMLElement).closest('.chips, .reorder, input, textarea, select')
      || p.clientX < 24 || p.clientX > window.innerWidth - 24;
    touch.current = skip ? null : { x: p.clientX, y: p.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const p = e.changedTouches[0];
    const i = TABS.findIndex(([k]) => k === tab);
    const next = swipeTo(i, TABS.length, p.clientX - from.x, p.clientY - from.y);
    if (next !== i) go(TABS[next][0]);
  };

  const reorder = (ids: string[]) => setState((s) => ({ ...s, cards: s.cards.map((c) => ({ ...c, order: ids.indexOf(c.id) + 1 })) }));
  const openPay = (init: PayInit = {}) => {
    if (cards.length === 0) { setToast('먼저 카드를 추가해 주세요'); setSheet('catalog'); return; }
    setPay(init);
  };

  return (
    <>
      <div className="chrome">
        <div className="brandline">
          {cur
            ? <button type="button" className="back" onClick={() => setCardId(null)}>← 뒤로</button>
            : <div className="brand"><span className="mark">💳</span> 카드 혜택 지갑</div>}
          <div className="monthpill mono">{month.slice(0, 4)}년 {Number(month.slice(5))}월</div>
        </div>
      </div>
      <main aria-live="polite" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {cur ? (
          <Detail card={cur} cards={cards} txs={state.txs} today={today} month={month}
            onPay={openPay} onToggleDone={toggleDone} onEditTx={(tx) => setPay({ tx })}
            onOption={(refOf(cur, CATALOG)?.entry.variants.length ?? 0) > 1 ? () => setSheet('option') : undefined}
            onAllTx={() => { setFilter(cur.id); go('tx'); }} onEdit={() => setEditId(cur.id)} onAddBenefit={() => setBenId(cur.id)} />
        ) : tab === 'wallet' ? (
          <Wallet cards={cards} txs={state.txs} today={today} month={month} onOpen={openCard} onRecommend={() => setSheet('recommend')} onPay={() => openPay({})} onAdd={() => setSheet('catalog')} onManage={() => setSheet('manage')} />
        ) : tab === 'calendar' ? (
          <CalendarView cards={cards} txs={state.txs} today={today} onNew={(date) => openPay({ date })} onEdit={(tx) => setPay({ tx })} />
        ) : tab === 'tx' ? (
          <TxView cards={cards} txs={state.txs} month={month} filter={filter} setFilter={setFilter}
            onNew={() => openPay({})} onEdit={(tx) => setPay({ tx })} />
        ) : (
          <Backup state={state} onReplace={(s, m) => { setState(fresh(s)); setToast(m); }} onToast={setToast} />
        )}
      </main>
      <nav className="seg tabbar" role="tablist" aria-label="화면">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k && !cur} className={tab === k && !cur ? 'on' : ''} onClick={() => go(k)}>{l}</button>
        ))}
      </nav>

      {sheet === 'recommend' && (
        <RecommendSheet cards={cards} txs={state.txs} today={today} onClose={() => setSheet(null)}
          onRecord={(init) => { setSheet(null); setPay(init); }} />
      )}
      {sheet === 'catalog' && <CatalogSheet catalog={CATALOG} owned={state.cards} onPick={addCard} onCustom={() => setSheet('custom')} onClose={() => setSheet(null)} />}
      {sheet === 'option' && cur && <OptionSheet card={cur} catalog={CATALOG} owned={state.cards} onPick={changeOption} onClose={() => setSheet(null)} />}
      {sheet === 'manage' && (
        <ManageSheet cards={cards} counts={counts} onClose={() => setSheet(null)} onReorder={reorder}
          onDelete={(id) => askDelete(id, 'manage')} onAdd={() => setSheet('catalog')} />
      )}
      {editCard && (
        <EditCardSheet key={editCard.id} card={editCard} original={refOf(editCard, CATALOG)?.entry.theme}
          onSave={saveCard} onDelete={() => askDelete(editCard.id, 'edit')} onClose={() => setEditId(null)} />
      )}
      {benCard && <BenefitSheet card={benCard} onSave={addBenefits} onClose={() => setBenId(null)} />}
      {pending && (
        <DeleteModal card={pending.card} txCount={counts[pending.card.id] || 0}
          onCancel={() => setPending(null)} onCard={() => removeCard(false)} onAll={() => removeCard(true)} />
      )}
      {sheet === 'custom' && <CustomSheet onSave={addCard} onClose={() => setSheet(null)} />}
      {pay && (
        <PaySheet init={pay} cards={cards} txs={state.txs} today={today} activeCard={cur?.id}
          onSave={saveTx} onDelete={delTx} onClose={() => setPay(null)} />
      )}
      <div className={`toast ${toast ? 'on' : ''}`} role="status" aria-live="polite">{toast}</div>
    </>
  );
}

/* ---------- 지갑 ---------- */
function Wallet({ cards, txs, today, month, onOpen, onPay, onAdd, onManage, onRecommend }: {
  cards: Card[]; txs: Transaction[]; today: string; month: string; onOpen: (id: string) => void; onPay: () => void; onAdd: () => void;
  onManage: () => void; onRecommend: () => void;
}) {
  const all = txs.filter((t) => monthOf(t.date) === month && cards.some((c) => c.id === t.cardId));
  const totalBenefit = sumBen(all);
  const totalLimit = cards.reduce((s, c) => s + limitOf(c), 0);
  const totalCapped = cards.reduce((s, c) => s + cappedUsed(c, month, txs), 0);
  const usedPct = totalLimit ? Math.max(0, Math.min(100, (totalCapped / totalLimit) * 100)) : 0;
  const spendCards = cards.filter((c) => c.target > 0);
  const met = spendCards.filter((c) => spendOf(c, month, txs) >= c.target).length;
  const CIRC = 2 * Math.PI * 26;

  const near: string[] = [];
  cards.forEach((c) => c.benefits.forEach((b) => {
    if (!b.limit) return;
    const u = usageOf(c, b.id, month, txs).used;
    if (u >= b.limit) near.push(`${c.short} · ${b.name} 혜택 완료`);
    else if (c.done?.[b.id] !== month && u / b.limit >= 0.8) near.push(`${c.short} · ${b.name} 혜택 얼마 안 남음`);
  }));

  return (
    <>
      <section className="hero">
        <div className="hero-l">
          <div className="kicker">이번 달 받은 혜택</div>
          <div className="amt"><b className="mono">{fmt(totalBenefit)}</b><span>원</span></div>
          <div className="sub">
            {!cards.length ? '카드를 추가하면 이번 달 혜택이 여기에 쌓여요'
              : totalLimit ? `혜택 한도 ${fmt(totalLimit)}원 중 ${Math.round(usedPct)}% 사용 · ${fmt(Math.max(0, totalLimit - totalCapped))}원 남았어요` : '한도 없는 혜택만 있어요'}
          </div>
          <div className="tags">
            <span className="htag">{spendCards.length ? `실적 충족 ${met}/${spendCards.length}` : '실적 조건 없음'}</span>
            <span className="htag">결제 {all.filter((t) => t.kind !== 'benefit' && t.amount > 0).length}건</span>
            <span className="htag">피킹률 {pickLabel(all)}</span>
          </div>
        </div>
        <div className="ring">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle className="ringbg" cx="32" cy="32" r="26" />
            <circle className="ringfg" cx="32" cy="32" r="26" transform="rotate(-90 32 32)"
              style={{ strokeDasharray: CIRC.toFixed(1), strokeDashoffset: (CIRC * (1 - usedPct / 100)).toFixed(1) }} />
          </svg>
          <div className="ringtxt"><b className="mono">{Math.round(usedPct)}%</b><span>혜택 받음</span></div>
        </div>
      </section>
      {cards.length > 0 && (
        <button type="button" className="recbar" onClick={onRecommend}><b>결제 카드 추천</b><span>혜택 큰 카드 찾기 ›</span></button>
      )}
      <button type="button" className="btn primary wide wallet-pay" onClick={onPay}>＋ 결제 입력</button>

      <div className="sec-head"><h2>내 카드</h2>
        <span className="head-btns">
          {cards.length > 0 && <button type="button" className="addbtn" onClick={onManage}>카드 관리</button>}
          <button type="button" className="addbtn" onClick={onAdd}>＋ 카드 추가</button>
        </span></div>
      {cards.length === 0 && (
        <div className="empty">
          <span className="em">💳</span><b>아직 등록한 카드가 없어요</b>
          <p>카드 이름을 검색해 고르면<br />전월 실적 조건과 혜택이 자동으로 채워져요.</p>
          <button type="button" className="btn primary" onClick={onAdd}>카드 검색하기</button>
        </div>
      )}
      <div className="cards">
        {cards.map((c) => {
          const ct = monthTxs(c.id, month, txs);
          const spend = spendOf(c, month, txs);
          const ben = sumBen(ct);
          const rem = Math.max(0, limitOf(c) - cappedUsed(c, month, txs));
          const spendPct = c.target ? Math.max(0, Math.min(100, (spend / c.target) * 100)) : 0;
          const d = promoDays(c.promoEnd, today);
          return (
            <article key={c.id} className="card-block" role="button" tabIndex={0}
              onClick={() => onOpen(c.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(c.id); } }}>
              <IssuerThumb card={c} />
              <div className="card-body">
                <div className="card-head">
                  <div className="card-title-wrap"><span className="card-title">{c.name}</span>{c.tag && <span className="card-tag">{c.tag}</span>}</div>
                  <div className="card-badges">
                    {d !== null && (d >= 0 ? <span className="cbadge pro">D-{d}</span> : <span className="cbadge">종료</span>)}
                    <span className="cbadge">{c.kind || '체크'}</span>
                  </div>
                  <span className="card-chev" aria-hidden="true">›</span>
                </div>
                <div className="card-meta">
                  {c.target > 0 ? (
                    <>
                      <div className="mline"><span>실적 <b className="mono">{fmt(spend)}</b>/{fmt(c.target)}원</span><span>혜택 <b className="money mono">{fmt(ben)}원</b></span></div>
                      <div className={`bar spendbar${spend >= c.target ? ' done' : ''}`}><i style={{ width: `${spendPct}%` }} /></div>
                      <div className="mline tiny"><span>{spend >= c.target ? '실적 충족 ✓' : `${fmt(c.target - spend)}원 남음`} · {limitOf(c) ? `혜택 ${fmt(rem)}원 더 가능` : '혜택 한도 없음'} · 피킹률 {pickLabel(ct)}</span></div>
                    </>
                  ) : (
                    <>
                      <div className="mline"><span>전월 실적 없음</span><span>혜택 <b className="money mono">{fmt(ben)}원</b></span></div>
                      <div className="mline tiny"><span>{limitOf(c) ? `혜택 한도 ${fmt(rem)}원 남음` : '혜택 한도 없음'} · {c.benefits.length}개 혜택 · 피킹률 {pickLabel(ct)}</span></div>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {cards.length > 0 && (
        <>
          <div className="sec-head"><h2>남은 혜택 한도</h2><span className="hint">{month.slice(5)}월 기준</span></div>
          <div className="panel-list">
            {cards.map((c) => {
              const ben = cappedUsed(c, month, txs);
              const lim = limitOf(c);
              return (
                <div className="limit-row" key={c.id} onClick={() => onOpen(c.id)}>
                  <span className="dot" style={{ background: c.theme.c1 }} />
                  <div className="lr-main">
                    <div className="lr-top"><b>{c.short}</b><span className="mono">{lim ? `${fmt(ben)} / ${fmt(lim)}원` : '한도 없음'}</span></div>
                    <div className="bar"><i style={{ width: `${lim ? Math.min(100, (ben / lim) * 100) : 0}%` }} /></div>
                  </div>
                  <span className="lr-rem">{lim ? `${fmt(Math.max(0, lim - ben))}원` : ''}</span>
                </div>
              );
            })}
          </div>
          {near.length > 0 && <div className="note-line"><span aria-hidden="true">🎁</span><div><b>이번 달 혜택 현황</b>{near.slice(0, 3).map((x) => <div key={x}>{x}</div>)}</div></div>}
        </>
      )}
    </>
  );
}

/* ---------- 결제 한 줄 ---------- */
function TxRow({ t, cards, onClick }: { t: Transaction; cards: Card[]; onClick: () => void }) {
  const c = cards.find((x) => x.id === t.cardId);
  const b = c?.benefits.find((x) => x.id === t.benefitId);
  const isBen = t.kind === 'benefit';
  const previous = !b && c && t.benefitId ? BENEFITS[t.benefitId]?.name ?? '' : null;
  const title = isBen ? (b ? `${b.name} 혜택 기록` : '혜택 기록') : t.merchant || '가맹점 미입력';
  const sub: string[] = [];
  if (t.amount < 0) sub.push('취소·환불');
  if (b) sub.push([b.name, ...(t.extras ?? []).map((x) => c?.benefits.find((y) => y.id === x.benefitId)?.name).filter(Boolean)].join(' + '));
  if (previous !== null) sub.push(`이전 옵션 혜택${previous ? ` (${previous})` : ''}`);
  if (!isBen) sub.push(c?.target ? (t.countsSpend ? '실적 포함' : '실적 제외') : '실적 무관');
  return (
    <div className={`tx${isBen ? ' is-ben' : ''}`} onClick={onClick} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}>
      <span className="txdot" style={{ background: c?.theme.c1 ?? '#9AA0AA' }} />
      <div className="tx-main"><b>{title}</b><span>{`${c?.short ?? '삭제된 카드'} · ${sub.join(' · ')}`}</span></div>
      <div className="tx-amt">
        {isBen ? <span className="dash">—</span> : <b className="mono">{fmt(t.amount)}</b>}
        {t.benefitAmount ? <em className="money mono">{signed(t.benefitAmount)}</em> : null}
      </div>
    </div>
  );
}

const byRecent = (a: Transaction, b: Transaction) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0);

function TxView({ cards, txs, month, filter, setFilter, onNew, onEdit }: {
  cards: Card[]; txs: Transaction[]; month: string; filter: string; setFilter: (f: string) => void; onNew: () => void; onEdit: (t: Transaction) => void;
}) {
  const list = txs.filter((t) => filter === 'all' || t.cardId === filter).sort(byRecent);
  const cur = list.filter((t) => monthOf(t.date) === month);
  const payTotal = cur.filter((t) => t.kind !== 'benefit').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const dates = [...new Set(list.map((t) => t.date))].sort((a, b) => b.localeCompare(a));
  return (
    <>
      <section className="paysum">
        <div className="psrow"><span>이번 달 결제</span><b className="mono">{fmt(payTotal)}원</b></div>
        <div className="psrow"><span>이번 달 혜택</span><b className="mono money">{fmt(sumBen(cur))}원</b></div>
        <button type="button" className="btn primary wide" onClick={onNew}>＋ 결제 입력</button>
      </section>
      <div className="chips">
        <button type="button" className={`chipbtn${filter === 'all' ? ' on' : ''}`} onClick={() => setFilter('all')}>전체</button>
        {cards.map((c) => (
          <button type="button" key={c.id} className={`chipbtn${filter === c.id ? ' on' : ''}`} onClick={() => setFilter(c.id)}>
            <i style={{ background: c.theme.c1 }} />{c.short}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <span className="em">🧾</span><b>아직 기록이 없어요</b>
          <p>카드를 고르고 결제를 입력하면<br />실적과 남은 한도가 바로 계산돼요.</p>
          <button type="button" className="btn primary" onClick={onNew}>첫 결제 기록하기</button>
        </div>
      ) : dates.map((d) => {
        const rows = list.filter((t) => t.date === d);
        const dPay = rows.filter((t) => t.kind !== 'benefit').reduce((s, t) => s + (Number(t.amount) || 0), 0);
        const dBen = sumBen(rows);
        return (
          <div className="txgroup" key={d}>
            <div className="day"><span>{dayLabel(d)}</span>
              <span className="mono">{dPay ? `${fmt(dPay)}원` : ''}{dBen ? <em className="money"> {signed(dBen)}</em> : null}</span></div>
            {rows.map((t) => <TxRow key={t.id} t={t} cards={cards} onClick={() => onEdit(t)} />)}
          </div>
        );
      })}
    </>
  );
}

/* ---------- 달력 ---------- */
const short = (n: number) => (Math.abs(n) >= 10000 ? `${Number((n / 10000).toFixed(1))}만` : fmt(n));

function CalendarView({ cards, txs, today, onNew, onEdit }: {
  cards: Card[]; txs: Transaction[]; today: string; onNew: (date: string) => void; onEdit: (t: Transaction) => void;
}) {
  const [month, setMonth] = useState(monthOf(today));
  const [day, setDay] = useState(today);
  const inMonth = txs.filter((t) => monthOf(t.date) === month);
  const rows = txs.filter((t) => t.date === day).sort(byRecent);
  const [view, setView] = useState<'days' | 'summary'>('days');
  const move = (step: number) => {
    const next = shiftMonth(month, step);
    setMonth(next);
    setDay(next === monthOf(today) ? today : `${next}-01`);
  };
  return (
    <>
      <div className="cal-head">
        <button type="button" aria-label="이전 달" onClick={() => move(-1)}>‹</button>
        <h2>{month.slice(0, 4)}년 {Number(month.slice(5))}월</h2>
        <button type="button" aria-label="다음 달" onClick={() => move(1)}>›</button>
      </div>
      <div className="cal-sum"><span>결제 <b className="mono">{fmt(payTotal(inMonth))}원</b></span><span>혜택 <b className="mono money">{fmt(sumBen(inMonth))}원</b></span><span>피킹률 <b className="mono">{pickLabel(inMonth)}</b></span></div>
      <div className="chips">
        <button type="button" className={`chipbtn${view === 'days' ? ' on' : ''}`} aria-pressed={view === 'days'} onClick={() => setView('days')}>달력</button>
        <button type="button" className={`chipbtn${view === 'summary' ? ' on' : ''}`} aria-pressed={view === 'summary'} onClick={() => setView('summary')}>영역별 요약</button>
      </div>
      {view === 'summary' ? <CategorySummary cards={cards} txs={inMonth} /> : (<>
      <div className="cal">
        {['일', '월', '화', '수', '목', '금', '토'].map((w) => <span key={w} className="cal-wk">{w}</span>)}
        {monthDays(month).map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const list = inMonth.filter((t) => t.date === d);
          const paid = payTotal(list);
          const got = sumBen(list);
          return (
            <button type="button" key={d} className={`cal-day${d === day ? ' on' : ''}${d === today ? ' today' : ''}`} aria-pressed={d === day} onClick={() => setDay(d)}>
              <span>{Number(d.slice(8))}</span>
              {paid !== 0 && <i className="mono">{short(paid)}</i>}
              {got !== 0 && <i className="mono money">{got > 0 ? '+' : ''}{short(got)}</i>}
            </button>
          );
        })}
      </div>
      <div className="sec-head"><h2>{dayLabel(day)}</h2><button type="button" className="addbtn" onClick={() => onNew(day)}>＋ 결제 입력</button></div>
      {rows.length
        ? <div className="last-tx">{rows.map((t) => <TxRow key={t.id} t={t} cards={cards} onClick={() => onEdit(t)} />)}</div>
        : <div className="note">이 날은 기록이 없어요.</div>}
      </>)}
    </>
  );
}

function CategorySummary({ cards, txs }: { cards: Card[]; txs: Transaction[] }) {
  const rows = byCategory(txs, cards, BENEFITS);
  const total = payTotal(txs);
  if (!rows.length) return <div className="note">이 달은 기록이 없어요.</div>;
  return (
    <div className="panel-list">
      {rows.map((r) => (
        <div className="cat-row" key={r.category}>
          <div className="lr-top"><b>{CATEGORY_LABEL[r.category]}</b><span className="mono">{fmt(r.spend)}원</span></div>
          <div className="bar"><i style={{ width: `${total > 0 ? Math.max(0, Math.min(100, (r.spend / total) * 100)) : 0}%` }} /></div>
          <div className="cat-sub"><span>혜택 <b className="mono money">{fmt(r.benefit)}원</b></span><span>피킹률 <b className="mono">{pickLabel(r.txs)}</b></span></div>
        </div>
      ))}
    </div>
  );
}

/* ---------- 카드 상세 ---------- */
function Detail({ card: c, cards, txs, today, month, onPay, onEditTx, onAllTx, onEdit, onAddBenefit, onOption, onToggleDone }: {
  card: Card; cards: Card[]; txs: Transaction[]; today: string; month: string;
  onPay: (i: PayInit) => void; onEditTx: (t: Transaction) => void; onAllTx: () => void; onEdit: () => void; onAddBenefit: () => void; onOption?: () => void; onToggleDone: (benefitId: string) => void;
}) {
  const ct = monthTxs(c.id, month, txs);
  const spend = spendOf(c, month, txs);
  const ben = sumBen(ct);
  const rem = Math.max(0, limitOf(c) - cappedUsed(c, month, txs));
  const spendPct = c.target ? Math.max(0, Math.min(100, (spend / c.target) * 100)) : 0;
  const recent = txs.filter((t) => t.cardId === c.id).sort(byRecent).slice(0, 3);
  const groups = c.groups.length ? c.groups : [{ key: 'base', label: '혜택' }];
  const pd = promoDays(c.promoEnd, today);
  // 이번 달에 더 받을 게 없는 혜택은 맨 밑으로
  const usedUp = (b: BenefitRule) => {
    const u = usageOf(c, b.id, month, txs);
    return c.done?.[b.id] === month || u.remaining <= 0 || (!!b.perMonth && u.count >= b.perMonth) || (!!b.period?.end && today > b.period.end);
  };
  const [allOf, setAllOf] = useState<Record<string, boolean>>({}); // 혜택을 모두 펼친 묶음

  return (
    <>
      <div className="detail-top">{onOption ? <button type="button" className="detail-edit-btn" onClick={onOption}>옵션 변경</button> : <span />}<button type="button" className="detail-edit-btn" onClick={onEdit}>카드 정보 수정</button></div>
      <section className="detail-hero">
        <div className="detail-hero-head">
          <IssuerThumb card={c} />
          <div className="detail-hero-title">
            <div className="detail-hero-name">{c.name}</div>
            <div className="detail-hero-sub">
              <span>{c.issuer}</span>
              <span className="cbadge">{c.kind || '체크'}</span>
              {c.tag && <span className="cbadge">{c.tag}</span>}
              {pd !== null && (pd >= 0 ? <span className="cbadge pro">프로모션 D-{pd}</span> : <span className="cbadge">프로모션 종료</span>)}
            </div>
          </div>
        </div>
        <div className="detail-kpis">
          <div className="dkpi"><span>이번 달 실적</span><b className="mono">{fmt(spend)}<i>원</i></b>
            <em>{c.target ? (spend >= c.target ? '목표 충족 ✓' : `${fmt(c.target - spend)}원 남음`) : '실적 조건 없음'}</em></div>
          <div className="dkpi"><span>이번 달 혜택</span><b className="mono money">{fmt(ben)}<i>원</i></b><em>{limitOf(c) ? `한도 ${fmt(rem)}원 남음` : '한도 없음'}</em></div>
        </div>
        <div className="detail-pick"><span>피킹률 <b className="mono">{pickLabel(ct)}</b></span><span>결제 {fmt(payTotal(ct))}원</span></div>
        {c.target > 0 && (
          <div className="spend-wrap">
            <div className="mline"><span>실적 {fmt(spend)} / {fmt(c.target)}원</span><span className="mono">{Math.round(spendPct)}%</span></div>
            <div className={`bar spendbar${spend >= c.target ? ' done' : ''}`}><i style={{ width: `${spendPct}%` }} /></div>
            <div className="spend-note">이번 달 실적이 다음 달 혜택 기준이 돼요.</div>
          </div>
        )}
      </section>
      <div className="actions">
        <button type="button" className="btn primary" onClick={() => onPay({ cardId: c.id })}>＋ 결제 입력</button>
        <button type="button" className="btn ghost" onClick={() => onPay({ cardId: c.id, benefitOnly: true })}>혜택만 기록</button>
      </div>

      {groups.map((g) => {
        const items = c.benefits.filter((b) => (b.group || 'base') === g.key).sort((x, y) => Number(usedUp(x)) - Number(usedUp(y)));
        if (!items.length) return null;
        return (
          <section key={g.key}>
            <div className="sec-head"><h2>{g.label}</h2>{g.sub && <span className="hint mono">{g.sub}</span>}</div>
            {(allOf[g.key] ? items : items.slice(0, SHOWN)).map((b) => <BenRow key={b.id} card={c} b={b} month={month} today={today} txs={txs} onQuick={() => onPay({ cardId: c.id, benefitId: b.id })} onDone={() => onToggleDone(b.id)} />)}
            {items.length > SHOWN && (
              <button type="button" className="btn ghost wide ben-more" aria-expanded={!!allOf[g.key]} onClick={() => setAllOf({ ...allOf, [g.key]: !allOf[g.key] })}>
                {allOf[g.key] ? '접기 ▴' : `혜택 ${items.length - SHOWN}개 더 보기 ▾`}
              </button>
            )}
          </section>
        );
      })}

      <div className="actions" style={{ marginTop: 12 }}><button type="button" className="btn ghost" onClick={onAddBenefit}>＋ 혜택 추가</button></div>
      <div className="sec-head"><h2>최근 결제</h2><span className="hint">{recent.length ? `${recent.length}건` : ''}</span></div>
      {recent.length ? (
        <>
          <div className="last-tx">{recent.map((t) => <TxRow key={t.id} t={t} cards={cards} onClick={() => onEditTx(t)} />)}</div>
          <div style={{ marginTop: 10 }}><button type="button" className="btn ghost wide" onClick={onAllTx}>전체 결제 내역 보기</button></div>
        </>
      ) : (
        <div className="empty"><span className="em">🧾</span><b>아직 결제 기록이 없어요</b><p>결제를 기록하면 실적과 한도가 자동으로 계산돼요.</p></div>
      )}

      <div className="detail-info">
        {c.spendNote && <div className="note"><b>실적 기준</b> · {c.spendNote}</div>}
        {c.note && <div className="note">{c.note}</div>}
        {c.unverified && <div className="note"><b>확인 전 정보</b> · 공식 상품설명서로 확인하기 전의 혜택이에요. 결제 전에 카드사 안내를 꼭 확인해 주세요.</div>}
        {(c.verifiedAt || c.sourceUrl) && (
          <div className="note">{c.verifiedAt && <>확인일 {c.verifiedAt} </>}{c.sourceUrl && <a href={c.sourceUrl} target="_blank" rel="noreferrer">카드사 공식 안내</a>}</div>
        )}
      </div>
    </>
  );
}

const SHOWN = 3; // 묶음마다 처음에 보여줄 혜택 수

function BenRow({ card, b, month, today, txs, onQuick, onDone }: { card: Card; b: BenefitRule; month: string; today: string; txs: Transaction[]; onQuick: () => void; onDone: () => void }) {
  const done = card.done?.[b.id] === month;
  const u = usageOf(card, b.id, month, txs);
  const unlimited = b.limit === null;
  const lim = Number(b.limit) || 0;
  const rem = u.remaining;
  const ended = !!(b.period?.end && today > b.period.end);
  const full = rem <= 0;
  const todayCount = monthTxs(card.id, month, txs).filter((t) => usesBenefit(t, b.id) && t.date === today && t.benefitAmount > 0).length;
  const cnt = b.perMonth ? `${u.count}/${b.perMonth}회` : b.perDay ? `${todayCount}/${b.perDay}회` : '';
  return (
    <details className={`ben${full || done ? ' is-full' : ''}`}>
      <summary className="ben-top">
        <div className="ben-title"><b>{b.name}</b>{b.group === 'promo' && <span className="tag pro">프로모션</span>}</div>
        <div className="ben-right">{cnt && <span className="cnt mono">{cnt}</span>}<span className="rate mono">{rateLabel(b)}</span></div>
        <span className="ben-state">{ended ? '종료' : done ? '이번 달 완료' : unlimited ? '한도 없음' : full ? '혜택 다 받음' : `${fmt(rem)}원 남음`}</span>
      </summary>
      {b.note && <div className="ben-note">{b.note}</div>}
      {!unlimited && <div className="bar benbar"><i style={{ width: `${lim ? Math.max(0, Math.min(100, (u.used / lim) * 100)) : 0}%` }} /></div>}
      <div className="ben-bot">
        <span className="mono">{unlimited ? `${fmt(u.used)}원 받음` : `${fmt(lim)}원 중 ${fmt(u.used)}원 사용`}</span>
        <span className={`rem${full ? ' full' : ''}`}>{unlimited ? '한도 없음' : full ? '혜택 다 받음' : `${fmt(rem)}원 남음`}</span>
      </div>
      <div className="ben-foot">
        <span className="cond">{condLabel(b)}</span>
        <span className="ben-actions">
          {!ended && !full && <button type="button" className="mini" aria-pressed={done} onClick={onDone}>{done ? '완료 취소' : '✓ 이번 달 완료'}</button>}
        <button type="button" className="mini" disabled={ended} onClick={onQuick}>{ended ? '종료' : '＋ 결제 기록'}</button>
        </span>
      </div>
    </details>
  );
}

function CustomSheet({ onSave, onClose }: { onSave: (c: Card) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [target, setTarget] = useState('');
  const [sw, setSw] = useState(0);
  const [bName, setBName] = useState('');
  const [bCat, setBCat] = useState<Category | ''>('');
  const [rate, setRate] = useState('');
  const [limit, setLimit] = useState('');
  const [kw, setKw] = useState('');
  const [err, setErr] = useState('');
  const [local, setLocal] = useState(false);
  const [charge, setCharge] = useState('');
  const submit = () => {
    if (!name.trim()) return setErr(local ? '지역화폐 이름을 입력해 주세요' : '카드 이름을 입력해 주세요');
    if (local) {
      const r = Number(rate) / 100;
      if (!(r > 0 && r <= 1) || !(Number(charge) > 0)) return setErr('인센티브율과 한도를 입력해 주세요');
      return onSave(localCard(name.trim(), r, Number(charge), themeOf(SWATCHES[sw])));
    }
    const benefits: BenefitRule[] = [];
    if (bName.trim()) {
      const r = Number(rate) / 100;
      if (!(r > 0) || !(Number(limit) > 0)) return setErr('혜택 할인율과 월 한도를 입력해 주세요');
      benefits.push({
        id: uid('b'), group: 'main', category: bCat || guessCategory(bName), name: bName.trim(), type: 'rate', rate: r, limit: Number(limit), note: '직접 입력',
        keywords: kw.split(',').map((s) => s.trim()).filter(Boolean),
      });
    }
    onSave({
      id: uid('custom'), order: 0, name: name.trim(), short: name.trim().slice(0, 8), issuer: issuer.trim() || '직접 입력',
      kind: '체크', target: Number(target) || 0, exclusions: [], spendNote: '직접 입력한 카드예요.', note: '직접 등록한 카드',
      theme: themeOf(SWATCHES[sw]),
      groups: [{ key: 'main', label: '혜택' }], benefits,
    });
  };
  return (
    <Sheet title="직접 카드 만들기" onClose={onClose}
      foot={<button type="button" className="btn primary wide" onClick={submit}>카드 추가</button>}>
      <div className="seg kind" role="group" aria-label="종류">
        <button type="button" className={local ? '' : 'on'} aria-pressed={!local} onClick={() => setLocal(false)}>카드</button>
        <button type="button" className={local ? 'on' : ''} aria-pressed={local} onClick={() => setLocal(true)}>지역화폐</button>
      </div>
      <div className="field"><label htmlFor="cn">{local ? '지역화폐 이름' : '카드 이름'}</label><input id="cn" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
      {local ? (
        <div className="row2">
          <div className="field"><label htmlFor="lr">인센티브율(%)</label><input id="lr" type="number" inputMode="decimal" placeholder="예: 7" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
          <div className="field"><label htmlFor="lc">인센티브 적용 한도 (월, 원)</label><input id="lc" type="number" inputMode="numeric" placeholder="예: 500000" value={charge} onChange={(e) => setCharge(e.target.value)} /></div>
        </div>
      ) : (
      <div className="row2">
        <div className="field"><label htmlFor="ci">카드사</label><input id="ci" type="text" value={issuer} onChange={(e) => setIssuer(e.target.value)} /></div>
        <div className="field"><label htmlFor="ct">전월 실적(원)</label><input id="ct" type="number" inputMode="numeric" placeholder="없으면 0" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
      </div>
      )}
      <div className="field"><label>카드 색</label>
        <div className="swatches">{SWATCHES.map((s, i) => (
          <button type="button" key={i} aria-label={`색 ${i + 1}`} className={`swatch${sw === i ? ' on' : ''}`} style={{ background: `linear-gradient(135deg, ${s[0]}, ${s[1]})` }} onClick={() => setSw(i)} />
        ))}</div></div>
      {!local && <div className="field"><label>첫 혜택 (선택)</label>
        <div className="cgrid">
          <input className="full" type="text" placeholder="혜택 이름 (예: 카페)" aria-label="혜택 이름" value={bName} onChange={(e) => setBName(e.target.value)} />
          <CategorySelect value={bCat} onChange={setBCat} />
          <input type="number" inputMode="decimal" placeholder="할인율 %" aria-label="할인율" value={rate} onChange={(e) => setRate(e.target.value)} />
          <input type="number" inputMode="numeric" placeholder="월 한도 원" aria-label="월 한도" value={limit} onChange={(e) => setLimit(e.target.value)} />
          <input className="full" type="text" placeholder="가맹점 키워드 (쉼표로 구분)" aria-label="가맹점 키워드" value={kw} onChange={(e) => setKw(e.target.value)} />
        </div></div>}
      {err && <div className="formerr">{err}</div>}
    </Sheet>
  );
}

/* ---------- 결제 입력 ---------- */
function PaySheet({ init, cards, txs, today, activeCard, onSave, onDelete, onClose }: {
  init: PayInit; cards: Card[]; txs: Transaction[]; today: string; activeCard?: string;
  onSave: (t: Transaction, isNew: boolean) => void; onDelete: (id: string) => void; onClose: () => void;
}) {
  const t0 = init.tx;
  const benefitOnly = t0 ? t0.kind === 'benefit' : !!init.benefitOnly;
  const [cardId, setCardId] = useState(t0?.cardId ?? init.cardId ?? activeCard ?? cards[0].id);
  const [date, setDate] = useState(t0?.date ?? init.date ?? today);
  const [amount, setAmount] = useState(t0 && !benefitOnly ? String(Math.abs(t0.amount)) : init.amount ? String(init.amount) : '');
  const [refund, setRefund] = useState(!!t0 && t0.amount < 0);
  const [merchant, setMerchant] = useState(t0?.merchant ?? init.merchant ?? '');
  const [benefitId, setBenefitId] = useState<string | null>(t0 ? t0.benefitId : init.benefitId ?? null);
  const [picked, setPicked] = useState<string[] | null>(t0 ? (t0.extras ?? []).map((x) => x.benefitId) : init.extraIds ?? null); // 함께 받는 혜택. null: 자동
  const [autoPick, setAutoPick] = useState(!t0 && !init.benefitId);
  const [override, setOverride] = useState(initialOverride(t0));
  const [category, setCategory] = useState<Category | null>(t0?.categoryOverride ?? null); // null: 혜택에 맞춰 자동
  const [counts, setCounts] = useState(t0 ? t0.countsSpend !== false : true);
  const [exclusion, setExclusion] = useState<string | null>(t0?.exclusion ?? null);
  const [err, setErr] = useState('');
  const [changing, setChanging] = useState(false); // 이전 옵션 혜택을 바꾸는 중

  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  const ben = card.benefits.find((b) => b.id === benefitId) ?? null;
  const autoCategory = categoryOf({ benefitId } as Transaction, card, BENEFITS);
  const match = matchBenefit(card, merchant);
  const amt = benefitOnly ? 0 : (refund ? -1 : 1) * Math.abs(Number(amount) || 0) || 0;
  const partners = benefitOnly ? [] : stackable(card, benefitId);
  const extraIds = (picked ?? autoExtras(card, benefitId, merchant)).filter((id) => partners.some((b) => b.id === id));
  const stack = ben && !benefitOnly && amt !== 0 ? stackBenefit(card, ben, extraIds, amt, date, txs, t0?.id) : null;
  const auto = stack?.total ?? 0;
  const parts = stack && ben ? [{ benefit: ben, e: stack.main }, ...stack.extras] : [];
  const manual = override !== '';
  // 옵션을 바꾸기 전에 고른 혜택: 지금 카드에는 규칙이 없다
  const previousId = t0?.benefitId && card.id === t0.cardId && !card.benefits.some((b) => b.id === t0.benefitId) ? t0.benefitId : null;
  const isPrevious = !!previousId && benefitId === previousId;
  const previousName = previousId ? BENEFITS[previousId]?.name : undefined;
  const oldExtras = (t0?.extras ?? []).map((x) => x.benefitId);
  const sameExtras = isPrevious || (oldExtras.length === extraIds.length && oldExtras.every((id) => extraIds.includes(id)));
  const saved = benefitToSave({ t0, cardId: card.id, date, amount: amt, benefitId, override, auto, hasBenefit: !!ben, sameExtras });
  const eff = saved.benefitAmount;
  // 금액이 그대로인 기록은 나눠 둔 몫도 그대로 둔다
  const extras = saved.kept || (t0 && sameExtras && t0.benefitId === benefitId && t0.cardId === card.id && t0.amount === amt && t0.date === date && t0.benefitAmount === eff) ? t0?.extras : stack ? splitExtras(stack, eff) : undefined;
  const cardMonth = monthTxs(card.id, monthOf(date), txs.filter((t) => t.id !== t0?.id));

  const pickCard = (id: string) => {
    if (id === card.id) return; // 같은 카드를 다시 눌러도 고른 혜택을 지킨다
    const c = cards.find((x) => x.id === id);
    const restore = !!t0 && id === t0.cardId; // 원래 카드로 돌아오면 저장된 선택으로
    setChanging(false); setCardId(id); setAutoPick(!restore); setPicked(restore ? (t0!.extras ?? []).map((x) => x.benefitId) : null);
    setBenefitId(restore ? t0!.benefitId : (c && matchBenefit(c, merchant)?.id) ?? null);
    setOverride(restore ? initialOverride(t0) : ''); setExclusion(restore ? t0!.exclusion : null);
    setCounts(restore ? t0!.countsSpend !== false : c ? spendDefault(c, null) : false);
  };
  /** 다른 혜택을 고르면 함께 받는 혜택도 그에 맞춰 다시 정한다 */
  const pickBenefit = (id: string | null) => {
    if (id === benefitId) return;
    setBenefitId(id); setPicked(null);
  };
  const onMerchant = (v: string) => {
    setMerchant(v);
    if (autoPick) pickBenefit(matchBenefit(card, v)?.id ?? null);
  };
  const switchRefund = (next: boolean) => { if (next === refund) return; setRefund(next); setOverride(''); };
  const onAmount = (v: string) => {
    if (v.startsWith('-')) switchRefund(true);
    setAmount(v.replace('-', ''));
  };
  const toggleExcl = (x: string) => {
    const next = exclusion === x ? null : x;
    setExclusion(next);
    setCounts(spendDefault(card, next));
  };

  const benefitRow = (b: BenefitRule) => {
    const rem = usageOf(card, b.id, monthOf(date), cardMonth).remaining;
    const stores = storesOf(b);
    return (
      <button type="button" key={b.id} className={`bp-row${benefitId === b.id ? ' on' : ''}`} onClick={() => { pickBenefit(b.id); setAutoPick(false); setOverride(''); }}>
        <span className="bp-name with-stores"><span>{b.name}</span>{match?.id === b.id && <em>추천</em>}{stores && <small>{stores}</small>}</span>
        <span className="bp-meta"><span className="mono">{rateLabel(b)}</span>{!!b.minAmount && <span>{fmt(b.minAmount)}원+</span>}<span>{rem === Infinity ? '한도 없음' : rem ? `${fmt(rem)}원 남음` : '다 받음'}</span></span>
      </button>
    );
  };

  const submit = () => {
    if (!date) return setErr('날짜를 입력해 주세요');
    if (benefitOnly) {
      if (!benefitId) return setErr('혜택 영역을 골라 주세요');
      if (!(eff > 0)) return setErr('받은 혜택 금액을 입력해 주세요');
    } else if (!amt) return setErr(refund ? '취소된 금액을 입력해 주세요' : '결제 금액을 입력해 주세요');
    onSave({
      id: t0?.id ?? uid('tx'), cardId: card.id, kind: benefitOnly ? 'benefit' : 'spend', date, amount: amt,
      merchant: merchant.trim(), benefitId, benefitAmount: eff, autoAmount: saved.autoAmount, extras: extras?.length ? extras : undefined,
      categoryOverride: !benefitOnly && category && category !== autoCategory ? category : undefined,
      countsSpend: benefitOnly ? false : card.target ? counts : false, exclusion: benefitOnly ? null : exclusion,
      note: t0?.note, createdAt: t0?.createdAt ?? Date.now(),
    }, !t0);
  };

  return (
    <Sheet title={benefitOnly ? (t0 ? '혜택 기록 수정' : '혜택만 기록') : `${refund ? '취소·환불' : '결제'} ${t0 ? '수정' : '입력'}`} onClose={onClose}
      foot={<>
        <button type="button" className="btn primary wide" onClick={submit}>{t0 ? '수정 저장' : '저장'}</button>
        {t0 && <button type="button" className="btn danger" onClick={() => onDelete(t0.id)}>삭제</button>}
      </>}>
      <div className="field"><label>카드</label>
        <div className="cbtns">{cards.map((x) => (
          <button type="button" key={x.id} className={`cbtn${x.id === card.id ? ' on' : ''}`} style={{ '--c': x.theme.c1 } as React.CSSProperties} onClick={() => pickCard(x.id)}><i />{x.short}</button>
        ))}</div></div>
      {!benefitOnly && (
        <div className="seg kind" role="group" aria-label="기록 종류">
          <button type="button" className={refund ? '' : 'on'} aria-pressed={!refund} onClick={() => switchRefund(false)}>결제</button>
          <button type="button" className={refund ? 'on' : ''} aria-pressed={refund} onClick={() => switchRefund(true)}>취소·환불 (−)</button>
        </div>
      )}
      <div className="row2">
        <div className="field"><label htmlFor="pd">{benefitOnly ? '받은 날' : refund ? '취소일' : '결제일'}</label><input id="pd" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
        {!benefitOnly && <div className="field"><label htmlFor="pa">{refund ? '취소 금액 (−)' : '결제 금액'}</label>
          <input id="pa" autoFocus={!t0 && !!init.benefitId} type="number" inputMode="numeric" min={0} step={100} placeholder="0" value={amount} onChange={(e) => onAmount(e.target.value)} /></div>}
      </div>
      {!benefitOnly && (
        <>
          <div className="quick">{[3000, 5000, 10000, 30000, 50000].map((v) => (
            <button type="button" key={v} onClick={() => setAmount(String((Number(amount) || 0) + v))}>+{v >= 10000 ? `${v / 10000}만` : `${v / 1000}천`}</button>
          ))}</div>
          <div className="field"><label htmlFor="pm">가맹점</label>
            <input id="pm" type="text" placeholder="예: 스타벅스 강남점" autoComplete="off" value={merchant} onChange={(e) => onMerchant(e.target.value)} /></div>
        </>
      )}
      {isPrevious && !changing ? (
        <div className="field"><label>적용된 혜택</label>
          <div className="applied"><b>이전 옵션 혜택{previousName ? ` · ${previousName}` : ''}</b><span className="mono">{fmt(refund ? -Math.abs(t0!.benefitAmount) : Math.abs(t0!.benefitAmount))}원</span></div>
          <button type="button" className="linkbtn" onClick={() => setChanging(true)}>다른 혜택으로 바꾸기</button></div>
      ) : (
      <div className="field"><label>혜택 영역 {match && <span className="lab-hint">가맹점으로 ‘{match.name}’ 잡았어요</span>}</label>
        {/* 추천 혜택을 맨 위에 둔다. key 가 바뀌면 목록 스크롤도 처음으로 돌아간다 */}
        <div className="benpick" key={match?.id ?? 'none'}>
          {match && benefitRow(match)}
          {!benefitOnly && (
            <button type="button" className={`bp-row${!benefitId ? ' on' : ''}`} onClick={() => { pickBenefit(null); setAutoPick(false); setOverride(''); }}>
              <span className="bp-name">혜택 없음</span><span className="bp-meta">실적만 기록</span></button>
          )}
          {card.benefits.filter((b) => b.id !== match?.id).map(benefitRow)}
          {card.benefits.length === 0 && <div className="bp-empty">등록된 혜택이 없어요. 실적만 기록할 수 있어요.</div>}
        </div>
        {previousId && (
          <button type="button" className="linkbtn" onClick={() => { setBenefitId(previousId); setPicked(oldExtras); setOverride(initialOverride(t0)); setChanging(false); }}>원래 혜택으로 되돌리기</button>
        )}</div>
      )}

      {partners.length > 0 && (
        <div className="field"><label>함께 받는 혜택 <span className="lab-hint">해당하면 눌러 주세요</span></label>
          <div className="xchips">{partners.map((b) => (
            <button type="button" key={b.id} className={`xchip cat${extraIds.includes(b.id) ? ' on' : ''}`} aria-pressed={extraIds.includes(b.id)}
              onClick={() => { setPicked(toggleExtra(card, extraIds, b.id)); setOverride(''); }}>{b.name} {rateLabel(b)}</button>
          ))}</div></div>
      )}

      {!benefitOnly && (
        <div className="field"><label>지출 분류</label>
          <div className="xchips">{(autoCategory === 'all' ? ['all' as const, ...PAY_CATEGORIES] : PAY_CATEGORIES).map((c) => (
            <button type="button" key={c} className={`xchip cat${(category ?? autoCategory) === c ? ' on' : ''}`} aria-pressed={(category ?? autoCategory) === c} onClick={() => setCategory(c === autoCategory ? null : c)}>{CATEGORY_LABEL[c]}</button>
          ))}</div></div>
      )}

      <div className="preview">
        {isPrevious ? <div className="pv-empty">옵션을 바꾸기 전에 적용된 혜택이에요. 그대로 저장하면 기록이 유지돼요.</div>
          : benefitOnly ? <div className="pv-empty">카드사에서 이미 받은 혜택 금액만 기록해요. 실적에는 반영되지 않아요.</div>
          : !amt ? <div className="pv-empty">{refund ? '취소 금액을 입력하면 빠지는 혜택을 계산해요' : '결제 금액을 입력하면 예상 혜택을 계산해요'}</div>
          : !ben ? <div className="pv-empty">혜택 영역을 고르면 예상 혜택을 계산해요</div>
          : (
            <>
              <div className="pv-top"><span>{refund ? '빠지는 혜택' : '예상 혜택'}<em>{manual ? '직접 입력' : saved.kept ? '저장된 금액' : '자동 계산'}</em></span><b className="mono">{fmt(eff)}원</b></div>
              {!saved.kept && parts.map(({ benefit: b, e }) => (e.reasons.length
                ? <ul className="pv-why" key={b.id}>{e.reasons.map((r) => <li key={r}>{parts.length > 1 ? `${b.name}: ${r}` : r}</li>)}</ul>
                : <div className="pv-why ok" key={b.id}>{b.name} {rateLabel(b)} {refund ? '만큼 빼요' : '적용'}{parts.length > 1 && ` · ${signed(e.amount)}원`}</div>))}
              {manual && !saved.kept && <div className="pv-why ok">자동 계산은 {fmt(auto)}원이에요</div>}
            </>
          )}
        {(ben || isPrevious) && (
          <div className="ovr"><label htmlFor="po">{benefitOnly ? '받은 금액' : refund ? '빠진 혜택 금액' : '실제 받은 금액'}</label>
            <div className="ovr-in">
              <input id="po" type="number" inputMode="numeric" min={0} step={10} placeholder={isPrevious ? String(Math.abs(t0!.benefitAmount)) : benefitOnly ? '0' : '자동'} value={override} onChange={(e) => setOverride(e.target.value)} />
              {!benefitOnly && !isPrevious && <button type="button" className="linkbtn" onClick={() => setOverride('')}>자동으로</button>}
            </div></div>
        )}
        {!benefitOnly && (
          <div className="pvfoot"><div className="pv-line"><span>실적 <b className="mono">{card.target && counts ? fmt(amt) : '0'}</b>원</span>
            <span>혜택 <b className="mono money">{fmt(eff)}</b>원</span></div></div>
        )}
      </div>

      {!benefitOnly && (
        <div className="field"><label>실적 인정</label>
          {!card.target ? <div className="spend-note">전월 실적 조건이 없는 카드예요. 실적 계산에서 빠져요.</div> : (
            <>
              <label className="check"><input type="checkbox" checked={counts} onChange={(e) => setCounts(e.target.checked)} /><span>실적에 포함</span></label>
              {card.spendNote && <div className="spend-note">{card.spendNote}</div>}
              {card.exclusions.length > 0 && <div className="xchips">{card.exclusions.map((x) => (
                <button type="button" key={x} className={`xchip${exclusion === x ? ' on' : ''}`} onClick={() => toggleExcl(x)}>{x}</button>
              ))}</div>}
            </>
          )}
        </div>
      )}
      {err && <div className="formerr">{err}</div>}
    </Sheet>
  );
}

/* ---------- 백업 ---------- */
function Backup({ state, onReplace, onToast }: { state: State; onReplace: (s: State, msg: string) => void; onToast: (m: string) => void }) {
  const [text, setText] = useState('');
  const [pending, setPending] = useState<State | null>(null);
  const pays = state.txs.filter((t) => t.kind !== 'benefit').length;
  const bens = state.txs.length - pays;

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportJSON(state)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `card-wallet-${isoOf(new Date())}.json`; a.click();
    URL.revokeObjectURL(url);
    onToast('백업 파일을 내려받았어요');
  };
  const accept = (raw: string) => {
    try {
      const s = sanitize(JSON.parse(raw));
      if (!s) return onToast('백업 파일 형식이 아니에요');
      setPending(s);
    } catch { onToast('파일을 읽지 못했어요'); }
  };
  return (
    <>
      <div className="sec-head" style={{ marginTop: 16 }}><h2>백업</h2><span className="hint">내 기록은 내 기기에만</span></div>
      <section className="panel"><h3>내보내기</h3>
        <p className="hint">카드와 결제 기록 전체를 JSON 파일 하나로 저장해요. 폰을 바꾸거나 기록을 되살릴 때 써요.</p>
        <button type="button" className="btn primary wide" onClick={download}>JSON 파일로 내려받기</button></section>
      <section className="panel"><h3>가져오기</h3>
        <p className="hint">내보낸 파일을 고르거나, 파일 내용을 붙여넣어 주세요. 같은 기록은 한 번만 들어가요.</p>
        <label className="filebox">📄 JSON 파일 고르기
          <input type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) accept(await f.text()); }} /></label>
        <textarea placeholder="여기에 백업 JSON을 붙여넣기" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
        <div style={{ marginTop: 8 }}><button type="button" className="btn ghost wide" onClick={() => text.trim() && accept(text)}>붙여넣은 내용 확인</button></div>
        {pending && (
          <div className="importbox">
            <b>카드 {pending.cards.length}장 · 기록 {pending.txs.length}건을 찾았어요</b>
            <p>합치면 지금 기록은 그대로 두고 없는 것만 추가해요. 덮어쓰면 지금 기록이 모두 바뀌어요.</p>
            <div className="ib-btns">
              <button type="button" className="btn primary" onClick={() => { onReplace(merge(state, pending), '합쳤어요'); setPending(null); setText(''); }}>합치기</button>
              <button type="button" className="btn danger" onClick={() => { if (confirm('지금 기록을 모두 바꿀까요?')) { onReplace(pending, '덮어썼어요'); setPending(null); setText(''); } }}>덮어쓰기</button>
              <button type="button" className="btn ghost" onClick={() => setPending(null)}>취소</button>
            </div>
          </div>
        )}
      </section>
      <section className="panel quiet"><h3>저장 위치</h3>
        <p className="hint">이 브라우저 안에만 저장돼요. 브라우저 데이터를 지우면 함께 사라지니, 가끔 백업 파일을 남겨 주세요.</p>
        <div className="datastat">카드 <b>{state.cards.length}</b>장 · 결제 <b>{pays}</b>건 · 혜택 기록 <b>{bens}</b>건</div>
        {(state.cards.length > 0 || state.txs.length > 0) && (
          <div style={{ marginTop: 12 }}><button type="button" className="btn danger wide" onClick={() => { if (confirm('모든 카드와 기록을 지울까요? 되돌릴 수 없어요.')) onReplace(emptyState(), '모두 지웠어요'); }}>전체 삭제</button></div>
        )}
      </section>
    </>
  );
}
