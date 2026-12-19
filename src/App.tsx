import { useEffect, useMemo, useState } from 'react';
import catalogJson from './data/cards.json';
import { fromCatalog, type CatalogCard } from './lib/catalog';
import {
  cappedUsed, condLabel, dayLabel, expectedBenefit, fmt, isoOf, limitOf, matchBenefit, monthOf, monthTxs, promoDays,
  rateLabel, spendDefault, spendOf, usageOf, won,
} from './lib/calc';
import { emptyState, exportJSON, load, merge, sanitize, save, uid, type State } from './lib/store';
import type { BenefitRule, Card, Transaction } from './lib/types';

const CATALOG = fromCatalog(catalogJson as unknown as CatalogCard[]);
type Tab = 'wallet' | 'tx' | 'backup';
type PayInit = { tx?: Transaction; cardId?: string; benefitId?: string; benefitOnly?: boolean };
type SheetKind = 'catalog' | 'custom';

const sumBen = (txs: Transaction[]) => txs.reduce((s, t) => s + (Number(t.benefitAmount) || 0), 0);

export default function App() {
  const [state, setState] = useState<State>(load);
  const [tab, setTab] = useState<Tab>('wallet');
  const [cardId, setCardId] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [sheet, setSheet] = useState<SheetKind | null>(null);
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
  useEffect(() => { document.body.classList.toggle('noscroll', !!(sheet || pay)); }, [sheet, pay]);

  const cards = useMemo(() => [...state.cards].sort((a, b) => a.order - b.order), [state.cards]);
  const cur = cards.find((c) => c.id === cardId) ?? null;

  const addCard = (c: Card) => {
    setState((s) => (s.cards.some((x) => x.id === c.id) ? s : { ...s, cards: [...s.cards, { ...c, order: s.cards.length + 1 }] }));
    setSheet(null);
    setToast(`${c.short} 카드를 추가했어요`);
  };
  const removeCard = (id: string) => {
    if (!confirm('이 카드와 결제 기록을 모두 삭제할까요?')) return;
    setState((s) => ({ cards: s.cards.filter((c) => c.id !== id), txs: s.txs.filter((t) => t.cardId !== id) }));
    setCardId(null);
    setToast('카드를 삭제했어요');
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
  const openPay = (init: PayInit = {}) => {
    if (cards.length === 0) { setToast('먼저 카드를 추가해 주세요'); setSheet('catalog'); return; }
    setPay(init);
  };

  return (
    <>
      <div className="chrome">
        <div className="brandline">
          <div className="brand"><span className="mark">💳</span> 카드 혜택 지갑</div>
          <div className="monthpill mono">{month.slice(0, 4)}년 {Number(month.slice(5))}월</div>
        </div>
        <nav className="seg" role="tablist" aria-label="화면">
          {([['wallet', '지갑'], ['tx', '결제'], ['backup', '백업']] as [Tab, string][]).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k && !cur} className={tab === k && !cur ? 'on' : ''} onClick={() => go(k)}>{l}</button>
          ))}
        </nav>
      </div>
      <main aria-live="polite">
        {cur ? (
          <Detail card={cur} cards={cards} txs={state.txs} today={today} month={month}
            onBack={() => setCardId(null)} onPay={openPay} onEditTx={(tx) => setPay({ tx })}
            onAllTx={() => { setFilter(cur.id); go('tx'); }} onRemove={() => removeCard(cur.id)} />
        ) : tab === 'wallet' ? (
          <Wallet cards={cards} txs={state.txs} today={today} month={month} onOpen={setCardId} onAdd={() => setSheet('catalog')} />
        ) : tab === 'tx' ? (
          <TxView cards={cards} txs={state.txs} month={month} filter={filter} setFilter={setFilter}
            onNew={() => openPay({})} onEdit={(tx) => setPay({ tx })} />
        ) : (
          <Backup state={state} onReplace={(s, m) => { setState(s); setToast(m); }} onToast={setToast} />
        )}
      </main>

      {sheet === 'catalog' && <CatalogSheet owned={state.cards} onPick={addCard} onCustom={() => setSheet('custom')} onClose={() => setSheet(null)} />}
      {sheet === 'custom' && <CustomSheet onSave={addCard} onClose={() => setSheet(null)} />}
      {pay && (
        <PaySheet init={pay} cards={cards} txs={state.txs} today={today} activeCard={cur?.id}
          onSave={saveTx} onDelete={delTx} onClose={() => setPay(null)} />
      )}
      <div className={`toast ${toast ? 'on' : ''}`} role="status" aria-live="polite">{toast}</div>
    </>
  );
}

/* ---------- 카드 얼굴 ---------- */
function Face({ card, today }: { card: Card; today: string }) {
  const t = card.theme;
  const d = promoDays(card.promoEnd, today);
  const sub = card.target > 0 ? `${card.tag ? card.tag + ' · ' : ''}전월 실적 ${fmt(card.target)}원` : `전월 실적 없음${card.tag ? ' · ' + card.tag : ''}`;
  const style = { '--c1': t.c1, '--c2': t.c2, '--d1': t.d1, '--fc': t.ink, '--fcsub': t.sub, '--wire': t.wire } as React.CSSProperties;
  return (
    <div className="face" style={style}>
      <div className="face-top">
        <span className="issuer">{card.issuer}</span>
        <span className="pills">
          {d !== null && (d >= 0 ? <span className="pill glow">프로모션 D-{d}</span> : <span className="pill">프로모션 종료</span>)}
          <span className="pill">{card.kind || '체크'}</span>
        </span>
      </div>
      <div className="face-mid">
        <span className="chip" aria-hidden="true" />
        <svg className="nfc" viewBox="0 0 24 24" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M5.5 4.8a13.5 13.5 0 0 1 0 14.4" /><path d="M9.6 7.4a9 9 0 0 1 0 9.2" /><path d="M13.7 9.9a4.8 4.8 0 0 1 0 4.2" />
          </g>
        </svg>
      </div>
      <div className="face-bot"><div className="face-name">{card.name}</div><div className="face-sub">{sub}</div></div>
    </div>
  );
}

/* ---------- 지갑 ---------- */
function Wallet({ cards, txs, today, month, onOpen, onAdd }: {
  cards: Card[]; txs: Transaction[]; today: string; month: string; onOpen: (id: string) => void; onAdd: () => void;
}) {
  const all = txs.filter((t) => monthOf(t.date) === month);
  const totalBenefit = sumBen(all);
  const totalLimit = cards.reduce((s, c) => s + limitOf(c), 0);
  const totalCapped = cards.reduce((s, c) => s + cappedUsed(c, month, txs), 0);
  const usedPct = totalLimit ? Math.min(100, (totalCapped / totalLimit) * 100) : 0;
  const spendCards = cards.filter((c) => c.target > 0);
  const met = spendCards.filter((c) => spendOf(c, month, txs) >= c.target).length;
  const CIRC = 2 * Math.PI * 26;

  const near: string[] = [];
  cards.forEach((c) => c.benefits.forEach((b) => {
    if (!b.limit) return;
    const u = usageOf(c, b.id, month, txs).used;
    if (u >= b.limit) near.push(`${c.short} ${b.name} 소진`);
    else if (u / b.limit >= 0.8) near.push(`${c.short} ${b.name} ${Math.round((u / b.limit) * 100)}%`);
  }));

  return (
    <>
      <section className="hero">
        <div className="hero-l">
          <div className="kicker">이번 달 받은 혜택</div>
          <div className="amt"><b className="mono">{fmt(totalBenefit)}</b><span>원</span></div>
          <div className="sub">
            {!cards.length ? '카드를 추가하면 이번 달 혜택이 여기에 쌓여요'
              : totalLimit ? `한도 ${fmt(totalLimit)}원 중 ${Math.round(usedPct)}% 사용 · ${fmt(Math.max(0, totalLimit - totalCapped))}원 남았어요` : '한도 없는 혜택만 있어요'}
          </div>
          <div className="tags">
            <span className="htag">{spendCards.length ? `실적 충족 ${met}/${spendCards.length}` : '실적 조건 없음'}</span>
            <span className="htag">결제 {all.filter((t) => t.kind !== 'benefit').length}건</span>
          </div>
        </div>
        <div className="ring">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle className="ringbg" cx="32" cy="32" r="26" />
            <circle className="ringfg" cx="32" cy="32" r="26" transform="rotate(-90 32 32)"
              style={{ strokeDasharray: CIRC.toFixed(1), strokeDashoffset: (CIRC * (1 - usedPct / 100)).toFixed(1) }} />
          </svg>
          <div className="ringtxt"><b className="mono">{Math.round(usedPct)}%</b><span>한도 사용</span></div>
        </div>
      </section>

      <div className="sec-head"><h2>내 카드</h2><button type="button" className="addbtn" onClick={onAdd}>＋ 카드 추가</button></div>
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
          const spendPct = c.target ? Math.min(100, (spend / c.target) * 100) : 0;
          return (
            <article key={c.id} className="card-block" role="button" tabIndex={0}
              onClick={() => onOpen(c.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(c.id); } }}>
              <Face card={c} today={today} />
              <div className="card-meta">
                {c.target > 0 ? (
                  <>
                    <div className="mline"><span>이번 달 실적</span><span className="mono"><b>{fmt(spend)}</b> / {fmt(c.target)}원</span></div>
                    <div className={`bar spendbar${spend >= c.target ? ' done' : ''}`}><i style={{ width: `${spendPct}%` }} /></div>
                    <div className="mline sub">
                      <span>{spend >= c.target ? '실적 충족 ✓' : `${fmt(c.target - spend)}원 더 쓰면 충족`}</span>
                      <span>혜택 <b className="money">{fmt(ben)}원</b></span>
                    </div>
                  </>
                ) : (
                  <div className="mline"><span>전월 실적 조건 없음</span><span>이번 달 혜택 <b className="money">{fmt(ben)}원</b></span></div>
                )}
                <div className="mline tiny"><span>{limitOf(c) ? `혜택 한도 ${fmt(rem)}원 남음` : '혜택 한도 없음'} · {c.benefits.length}개 혜택</span><span className="chev">›</span></div>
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
          {near.length > 0 && <div className="note-line">⚠️ 한도 임박 — {near.slice(0, 3).join(' · ')}</div>}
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
  const title = isBen ? (b ? `${b.name} 혜택 기록` : '혜택 기록') : t.merchant || '가맹점 미입력';
  const sub: string[] = [];
  if (b) sub.push(b.name);
  if (!isBen) sub.push(c?.target ? (t.countsSpend ? '실적 포함' : '실적 제외') : '실적 무관');
  return (
    <div className={`tx${isBen ? ' is-ben' : ''}`} onClick={onClick} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}>
      <span className="txdot" style={{ background: c?.theme.c1 ?? '#9AA0AA' }} />
      <div className="tx-main"><b>{title}</b><span>{`${c?.short ?? '삭제된 카드'} · ${sub.join(' · ')}`}</span></div>
      <div className="tx-amt">
        {isBen ? <span className="dash">—</span> : <b className="mono">{fmt(t.amount)}</b>}
        {t.benefitAmount ? <em className="money mono">+{fmt(t.benefitAmount)}</em> : null}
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
              <span className="mono">{dPay ? `${fmt(dPay)}원` : ''}{dBen ? <em className="money"> +{fmt(dBen)}</em> : null}</span></div>
            {rows.map((t) => <TxRow key={t.id} t={t} cards={cards} onClick={() => onEdit(t)} />)}
          </div>
        );
      })}
    </>
  );
}

/* ---------- 카드 상세 ---------- */
function Detail({ card: c, cards, txs, today, month, onBack, onPay, onEditTx, onAllTx, onRemove }: {
  card: Card; cards: Card[]; txs: Transaction[]; today: string; month: string; onBack: () => void;
  onPay: (i: PayInit) => void; onEditTx: (t: Transaction) => void; onAllTx: () => void; onRemove: () => void;
}) {
  const ct = monthTxs(c.id, month, txs);
  const spend = spendOf(c, month, txs);
  const ben = sumBen(ct);
  const rem = Math.max(0, limitOf(c) - cappedUsed(c, month, txs));
  const spendPct = c.target ? Math.min(100, (spend / c.target) * 100) : 0;
  const recent = txs.filter((t) => t.cardId === c.id).sort(byRecent).slice(0, 3);
  const groups = c.groups.length ? c.groups : [{ key: 'base', label: '혜택' }];

  return (
    <>
      <button type="button" className="back" onClick={onBack}>← 지갑</button>
      <div className="detail-face"><Face card={c} today={today} /></div>
      <div className="stats">
        <div className="stat"><span>이번 달 실적</span><b className="mono">{fmt(spend)}<i>원</i></b>
          <em>{c.target ? (spend >= c.target ? '목표 충족 ✓' : `${fmt(c.target - spend)}원 남음`) : '실적 조건 없음'}</em></div>
        <div className="stat"><span>이번 달 혜택</span><b className="mono money">{fmt(ben)}<i>원</i></b><em>{limitOf(c) ? `한도 ${fmt(rem)}원 남음` : '한도 없음'}</em></div>
      </div>
      {c.target > 0 && (
        <div className="spend-wrap">
          <div className="mline"><span>실적 {fmt(spend)} / {fmt(c.target)}원</span><span>{Math.round(spendPct)}%</span></div>
          <div className={`bar spendbar${spend >= c.target ? ' done' : ''}`}><i style={{ width: `${spendPct}%` }} /></div>
          <div className="spend-note">이번 달 실적이 다음 달 혜택 기준이 돼요.</div>
        </div>
      )}
      {c.spendNote && <div className="note"><b>실적 기준</b> · {c.spendNote}</div>}
      {c.note && <div className="note">{c.note}</div>}
      {c.unverified && <div className="note"><b>확인 전 정보</b> · 공식 상품설명서로 확인하기 전의 혜택이에요. 결제 전에 카드사 안내를 꼭 확인해 주세요.</div>}
      {(c.verifiedAt || c.sourceUrl) && (
        <div className="note">{c.verifiedAt && <>확인일 {c.verifiedAt} </>}{c.sourceUrl && <a href={c.sourceUrl} target="_blank" rel="noreferrer">카드사 공식 안내</a>}</div>
      )}
      <div className="actions">
        <button type="button" className="btn primary" onClick={() => onPay({ cardId: c.id })}>＋ 결제 입력</button>
        <button type="button" className="btn ghost" onClick={() => onPay({ cardId: c.id, benefitOnly: true })}>혜택만 기록</button>
      </div>

      {groups.map((g) => {
        const items = c.benefits.filter((b) => (b.group || 'base') === g.key);
        if (!items.length) return null;
        return (
          <section key={g.key}>
            <div className="sec-head"><h2>{g.label}</h2>{g.sub && <span className="hint mono">{g.sub}</span>}</div>
            {items.map((b) => <BenRow key={b.id} card={c} b={b} month={month} today={today} txs={txs} onQuick={() => onPay({ cardId: c.id, benefitId: b.id, benefitOnly: true })} />)}
          </section>
        );
      })}

      <div className="sec-head"><h2>최근 결제</h2><span className="hint">{recent.length ? `${recent.length}건` : ''}</span></div>
      {recent.length ? (
        <>
          <div className="last-tx">{recent.map((t) => <TxRow key={t.id} t={t} cards={cards} onClick={() => onEditTx(t)} />)}</div>
          <div style={{ marginTop: 10 }}><button type="button" className="btn ghost wide" onClick={onAllTx}>전체 결제 내역 보기</button></div>
        </>
      ) : (
        <div className="empty"><span className="em">🧾</span><b>아직 결제 기록이 없어요</b><p>결제를 기록하면 실적과 한도가 자동으로 계산돼요.</p></div>
      )}
      <div className="actions" style={{ marginTop: 18 }}><button type="button" className="btn danger" onClick={onRemove}>이 카드 삭제</button></div>
    </>
  );
}

function BenRow({ card, b, month, today, txs, onQuick }: { card: Card; b: BenefitRule; month: string; today: string; txs: Transaction[]; onQuick: () => void }) {
  const u = usageOf(card, b.id, month, txs);
  const unlimited = b.limit === null;
  const lim = Number(b.limit) || 0;
  const rem = u.remaining;
  const ended = !!(b.period?.end && today > b.period.end);
  const full = rem <= 0;
  const todayCount = monthTxs(card.id, month, txs).filter((t) => t.benefitId === b.id && t.date === today && t.benefitAmount > 0).length;
  const cnt = b.perMonth ? `${u.count}/${b.perMonth}회` : b.perDay ? `${todayCount}/${b.perDay}회` : '';
  return (
    <div className={`ben${full ? ' is-full' : ''}`}>
      <div className="ben-top">
        <div className="ben-title"><b>{b.name}</b>{b.group === 'promo' && <span className="tag pro">프로모션</span>}</div>
        <div className="ben-right">{cnt && <span className="cnt mono">{cnt}</span>}<span className="rate mono">{rateLabel(b)}</span></div>
      </div>
      {b.note && <div className="ben-note">{b.note}</div>}
      {!unlimited && <div className="bar benbar"><i style={{ width: `${lim ? Math.min(100, (u.used / lim) * 100) : 0}%` }} /></div>}
      <div className="ben-bot">
        <span className="mono">{unlimited ? `${fmt(u.used)}원 받음` : `${fmt(lim)}원 중 ${fmt(u.used)}원 사용`}</span>
        <span className={`rem${full ? ' full' : ''}`}>{unlimited ? '한도 없음' : full ? '한도 소진' : `${fmt(rem)}원 남음`}</span>
      </div>
      <div className="ben-foot">
        <span className="cond">{condLabel(b)}</span>
        <button type="button" className="mini" disabled={full || ended} onClick={onQuick}>{ended ? '종료' : full ? '소진' : '＋ 기록'}</button>
      </div>
    </div>
  );
}

/* ---------- 시트 공통 ---------- */
function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        <div className="sheet-body">
          <div className="shead"><h3>{title}</h3><button type="button" className="x" aria-label="닫기" onClick={onClose}>✕</button></div>
          {children}
          {foot && <div className="sheet-foot">{foot}</div>}
        </div>
      </section>
    </>
  );
}

function CatalogSheet({ owned, onPick, onCustom, onClose }: { owned: Card[]; onPick: (c: Card) => void; onCustom: () => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const key = q.toLowerCase().replace(/\s+/g, '');
  const hits = CATALOG.filter((c) => !key || (c.name + c.short + c.issuer + (c.tag ?? '')).toLowerCase().replace(/\s+/g, '').includes(key));
  return (
    <Sheet title="카드 추가" onClose={onClose}>
      {CATALOG.length > 0 && <div className="field"><label htmlFor="cq">카드 검색</label>
        <input id="cq" type="text" placeholder="카드 이름이나 카드사" value={q} onChange={(e) => setQ(e.target.value)} autoFocus autoComplete="off" /></div>}
      <div className="benpick" style={{ maxHeight: 340 }}>
        {hits.length === 0 && <div className="bp-empty">{CATALOG.length === 0 ? "아래에서 카드를 직접 만들어 주세요." : "검색 결과가 없어요. 아래에서 직접 카드를 만들 수 있어요."}</div>}
        {hits.map((c) => {
          const has = owned.some((o) => o.id === c.id);
          return (
            <button type="button" key={c.id} className="bp-row" disabled={has} style={has ? { opacity: 0.5 } : undefined}
              onClick={() => onPick(JSON.parse(JSON.stringify(c)))}>
              <span className="bp-name" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
                <span>{c.name}{c.unverified && <em style={{ marginLeft: 5, color: 'var(--warn)', background: 'var(--warn-soft)' }}>확인 전</em>}</span>
                <span style={{ fontWeight: 500, fontSize: 11, color: 'var(--ink3)' }}>{c.issuer} · {c.kind}{c.tag ? ` · ${c.tag}` : ''} · 혜택 {c.benefits.length}개</span>
              </span>
              <span className="bp-meta">{has ? '추가됨' : c.target ? `실적 ${fmt(c.target)}원` : '실적 없음'}</span>
            </button>
          );
        })}
      </div>
      <details className="custom" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) onCustom(); }}>
        <summary>목록에 없는 카드는 직접 만들기</summary>
      </details>
    </Sheet>
  );
}

const SWATCHES: [string, string, string, string][] = [
  ['#2E7CF6', '#0B54C9', '#08265F', '#FFFFFF'], ['#FFE24D', '#F5B301', '#232529', '#191713'],
  ['#2FBF8F', '#0E7C5A', '#06302A', '#FFFFFF'], ['#FF7A59', '#D23B2A', '#4A130C', '#FFFFFF'],
  ['#8B6CF0', '#5B3CC4', '#241257', '#FFFFFF'], ['#9AA0AA', '#5C5F66', '#2A2D34', '#FFFFFF'],
];

function CustomSheet({ onSave, onClose }: { onSave: (c: Card) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [issuer, setIssuer] = useState('');
  const [target, setTarget] = useState('');
  const [sw, setSw] = useState(0);
  const [bName, setBName] = useState('');
  const [rate, setRate] = useState('');
  const [limit, setLimit] = useState('');
  const [kw, setKw] = useState('');
  const [err, setErr] = useState('');
  const submit = () => {
    if (!name.trim()) return setErr('카드 이름을 입력해 주세요');
    const benefits: BenefitRule[] = [];
    if (bName.trim()) {
      const r = Number(rate) / 100;
      if (!(r > 0) || !(Number(limit) > 0)) return setErr('혜택 할인율과 월 한도를 입력해 주세요');
      benefits.push({
        id: uid('b'), group: 'main', name: bName.trim(), type: 'rate', rate: r, limit: Number(limit), note: '직접 입력',
        keywords: kw.split(',').map((s) => s.trim()).filter(Boolean),
      });
    }
    const [c1, c2, d1, ink] = SWATCHES[sw];
    onSave({
      id: uid('custom'), order: 0, name: name.trim(), short: name.trim().slice(0, 8), issuer: issuer.trim() || '직접 입력',
      kind: '체크', target: Number(target) || 0, exclusions: [], spendNote: '직접 입력한 카드예요.', note: '직접 등록한 카드',
      theme: { c1, c2, d1, ink, sub: 'rgba(255,255,255,.72)', wire: 'rgba(255,255,255,.10)' },
      groups: [{ key: 'main', label: '혜택' }], benefits,
    });
  };
  return (
    <Sheet title="직접 카드 만들기" onClose={onClose}
      foot={<button type="button" className="btn primary wide" onClick={submit}>카드 추가</button>}>
      <div className="field"><label htmlFor="cn">카드 이름</label><input id="cn" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label htmlFor="ci">카드사</label><input id="ci" type="text" value={issuer} onChange={(e) => setIssuer(e.target.value)} /></div>
        <div className="field"><label htmlFor="ct">전월 실적(원)</label><input id="ct" type="number" inputMode="numeric" placeholder="없으면 0" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
      </div>
      <div className="field"><label>카드 색</label>
        <div className="swatches">{SWATCHES.map((s, i) => (
          <button type="button" key={i} aria-label={`색 ${i + 1}`} className={`swatch${sw === i ? ' on' : ''}`} style={{ background: `linear-gradient(135deg, ${s[0]}, ${s[1]})` }} onClick={() => setSw(i)} />
        ))}</div></div>
      <div className="field"><label>첫 혜택 (선택)</label>
        <div className="cgrid">
          <input className="full" type="text" placeholder="혜택 이름 (예: 카페)" aria-label="혜택 이름" value={bName} onChange={(e) => setBName(e.target.value)} />
          <input type="number" inputMode="decimal" placeholder="할인율 %" aria-label="할인율" value={rate} onChange={(e) => setRate(e.target.value)} />
          <input type="number" inputMode="numeric" placeholder="월 한도 원" aria-label="월 한도" value={limit} onChange={(e) => setLimit(e.target.value)} />
          <input className="full" type="text" placeholder="가맹점 키워드 (쉼표로 구분)" aria-label="가맹점 키워드" value={kw} onChange={(e) => setKw(e.target.value)} />
        </div></div>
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
  const [date, setDate] = useState(t0?.date ?? today);
  const [amount, setAmount] = useState(t0 && !benefitOnly ? String(t0.amount) : '');
  const [merchant, setMerchant] = useState(t0?.merchant ?? '');
  const [benefitId, setBenefitId] = useState<string | null>(t0 ? t0.benefitId : init.benefitId ?? null);
  const [autoPick, setAutoPick] = useState(!t0 && !init.benefitId);
  const [override, setOverride] = useState(t0 && t0.benefitAmount !== t0.autoAmount ? String(t0.benefitAmount) : '');
  const [counts, setCounts] = useState(t0 ? t0.countsSpend !== false : true);
  const [exclusion, setExclusion] = useState<string | null>(t0?.exclusion ?? null);
  const [err, setErr] = useState('');

  const card = cards.find((c) => c.id === cardId) ?? cards[0];
  const ben = card.benefits.find((b) => b.id === benefitId) ?? null;
  const match = matchBenefit(card, merchant);
  const amt = benefitOnly ? 0 : Number(amount) || 0;
  const auto = ben && !benefitOnly && amt > 0
    ? expectedBenefit(card, ben, amt, date, txs, t0?.id)
    : { amount: 0, raw: 0, reasons: [] as string[], limit: 0, remaining: 0 };
  const manual = override !== '';
  const eff = manual ? Math.max(0, Number(override) || 0) : auto.amount;
  const cardMonth = monthTxs(card.id, monthOf(date), txs.filter((t) => t.id !== t0?.id));

  const pickCard = (id: string) => {
    setCardId(id); setBenefitId(null); setAutoPick(true); setOverride(''); setExclusion(null);
    const c = cards.find((x) => x.id === id);
    setCounts(c ? spendDefault(c, null) : false);
  };
  const onMerchant = (v: string) => {
    setMerchant(v);
    if (autoPick) setBenefitId(matchBenefit(card, v)?.id ?? null);
  };
  const toggleExcl = (x: string) => {
    const next = exclusion === x ? null : x;
    setExclusion(next);
    setCounts(spendDefault(card, next));
  };

  const submit = () => {
    if (!date) return setErr('날짜를 입력해 주세요');
    if (benefitOnly) {
      if (!benefitId) return setErr('혜택 영역을 골라 주세요');
      if (!(eff > 0)) return setErr('받은 혜택 금액을 입력해 주세요');
    } else if (!(amt > 0)) return setErr('결제 금액을 입력해 주세요');
    onSave({
      id: t0?.id ?? uid('tx'), cardId: card.id, kind: benefitOnly ? 'benefit' : 'spend', date, amount: amt,
      merchant: merchant.trim(), benefitId, benefitAmount: benefitId ? eff : 0, autoAmount: auto.amount,
      countsSpend: benefitOnly ? false : card.target ? counts : false, exclusion: benefitOnly ? null : exclusion,
      note: t0?.note, createdAt: t0?.createdAt ?? Date.now(),
    }, !t0);
  };

  return (
    <Sheet title={t0 ? (benefitOnly ? '혜택 기록 수정' : '결제 수정') : benefitOnly ? '혜택만 기록' : '결제 입력'} onClose={onClose}
      foot={<>
        <button type="button" className="btn primary wide" onClick={submit}>{t0 ? '수정 저장' : '저장'}</button>
        {t0 && <button type="button" className="btn danger" onClick={() => onDelete(t0.id)}>삭제</button>}
      </>}>
      <div className="field"><label>카드</label>
        <div className="cbtns">{cards.map((x) => (
          <button type="button" key={x.id} className={`cbtn${x.id === card.id ? ' on' : ''}`} style={{ '--c': x.theme.c1 } as React.CSSProperties} onClick={() => pickCard(x.id)}><i />{x.short}</button>
        ))}</div></div>
      <div className="row2">
        <div className="field"><label htmlFor="pd">{benefitOnly ? '받은 날' : '결제일'}</label><input id="pd" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></div>
        {!benefitOnly && <div className="field"><label htmlFor="pa">결제 금액</label>
          <input id="pa" type="number" inputMode="numeric" min={0} step={100} placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>}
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
      <div className="field"><label>혜택 영역 {match && <span className="lab-hint">가맹점으로 ‘{match.name}’ 잡았어요</span>}</label>
        <div className="benpick">
          {!benefitOnly && (
            <button type="button" className={`bp-row${!benefitId ? ' on' : ''}`} onClick={() => { setBenefitId(null); setAutoPick(false); setOverride(''); }}>
              <span className="bp-name">혜택 없음</span><span className="bp-meta">실적만 기록</span></button>
          )}
          {card.benefits.map((b) => {
            const rem = usageOf(card, b.id, monthOf(date), cardMonth).remaining;
            return (
              <button type="button" key={b.id} className={`bp-row${benefitId === b.id ? ' on' : ''}`} onClick={() => { setBenefitId(b.id); setAutoPick(false); setOverride(''); }}>
                <span className="bp-name">{b.name}{match?.id === b.id && <em>추천</em>}</span>
                <span className="bp-meta"><span className="mono">{rateLabel(b)}</span>{!!b.minAmount && <span>{fmt(b.minAmount)}원+</span>}<span>{rem === Infinity ? '한도 없음' : rem ? `${fmt(rem)}원 남음` : '소진'}</span></span>
              </button>
            );
          })}
          {card.benefits.length === 0 && <div className="bp-empty">등록된 혜택이 없어요. 실적만 기록할 수 있어요.</div>}
        </div></div>

      <div className="preview">
        {benefitOnly ? <div className="pv-empty">카드사에서 이미 받은 혜택 금액만 기록해요. 실적에는 반영되지 않아요.</div>
          : !amt ? <div className="pv-empty">결제 금액을 입력하면 예상 혜택을 계산해요</div>
          : !ben ? <div className="pv-empty">혜택 영역을 고르면 예상 혜택을 계산해요</div>
          : (
            <>
              <div className="pv-top"><span>예상 혜택<em>{manual ? '직접 입력' : '자동 계산'}</em></span><b className="mono">{fmt(eff)}원</b></div>
              {auto.reasons.length
                ? <ul className="pv-why">{auto.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                : <div className="pv-why ok">{ben.name} {rateLabel(ben)} 적용</div>}
              {manual && <div className="pv-why ok">자동 계산은 {fmt(auto.amount)}원이에요</div>}
            </>
          )}
        {ben && (
          <div className="ovr"><label htmlFor="po">{benefitOnly ? '받은 금액' : '실제 받은 금액'}</label>
            <div className="ovr-in">
              <input id="po" type="number" inputMode="numeric" min={0} step={10} placeholder={benefitOnly ? '0' : '자동'} value={override} onChange={(e) => setOverride(e.target.value)} />
              {!benefitOnly && <button type="button" className="linkbtn" onClick={() => setOverride('')}>자동으로</button>}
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
