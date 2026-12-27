import { useMemo, useState } from 'react';
import { fmt, monthOf, rateLabel } from './lib/calc';
import { quickChips, recommend, storesOf, type Pick } from './lib/recommend';
import type { Card, Transaction } from './lib/types';
import Sheet from './Sheet';

const AMOUNTS: [number, string][] = [[5000, '5천'], [10000, '1만'], [30000, '3만'], [50000, '5만']];

/** 함께 받는 혜택이 모두 비율이면 더해서 보여 준다 */
const totalRate = (p: Pick) => {
  const all = [p.benefit, ...p.extras.map((x) => x.benefit)];
  return all.every((b) => b.type === 'rate') ? rateLabel({ ...p.benefit, rate: all.reduce((s, b) => s + (b.rate ?? 0), 0) }) : rateLabel(p.benefit);
};

function CardName({ p }: { p: Pick }) {
  return (
    <span className="rec-card">
      <b>{p.card.name}</b>
      {p.card.tag && <span className="cbadge">{p.card.tag}</span>}
      {p.card.kind === '지역화폐' && <span className="cbadge pro">가맹점 여부 확인 필요</span>}
    </span>
  );
}

export default function RecommendSheet({ cards, txs, today, onRecord, onClose }: {
  cards: Card[]; txs: Transaction[]; today: string; onClose: () => void;
  onRecord: (init: { cardId: string; benefitId: string; extraIds: string[]; amount: number; merchant: string }) => void;
}) {
  const [q, setQ] = useState('');
  const [amount, setAmount] = useState('');
  const amt = Math.max(0, Number(amount) || 0);
  const chips = useMemo(() => quickChips(cards, monthOf(today)), [cards, today]);
  const result = useMemo(() => recommend({ cards, txs, query: q, amount: amt, date: today }), [cards, txs, q, amt, today]);
  const record = (p: Pick) => onRecord({ cardId: p.card.id, benefitId: p.benefit.id, extraIds: p.extras.map((x) => x.benefit.id), amount: amt, merchant: q.trim() });

  return (
    <Sheet title="결제 카드 추천" onClose={onClose}>
      <div className="field"><label htmlFor="rq">가맹점·혜택</label>
        <input id="rq" type="search" placeholder="예: 스타벅스, 배민, 편의점, 통신" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {chips.length > 0 && (
        <div className="xchips rec-chips">{chips.map((c) => (
          <button type="button" key={c} className={`xchip cat${q === c ? ' on' : ''}`} aria-pressed={q === c} onClick={() => setQ(q === c ? '' : c)}>{c}</button>
        ))}</div>
      )}
      <div className="field"><label htmlFor="ra">결제 예정 금액 (선택)</label>
        <input id="ra" type="number" inputMode="numeric" min={0} step={100} placeholder="적으면 실제 받을 금액으로 비교해요" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
      <div className="quick">{AMOUNTS.map(([v, l]) => (
        <button type="button" key={v} className={amt === v ? 'on' : ''} aria-pressed={amt === v} onClick={() => setAmount(amt === v ? '' : String(v))}>{l}</button>
      ))}</div>

      {!q.trim() ? <div className="note">가맹점을 적거나 위에서 영역을 고르면 혜택이 큰 카드부터 보여드려요.</div> : (
        <div aria-live="polite">
          {result.ranked.length === 0 && <div className="note">지금 바로 혜택을 받을 수 있는 카드가 없어요.</div>}
          {result.ranked.map((p, i) => (
            <article className={`rec${i === 0 ? ' top' : ''}`} key={p.card.id}>
              <div className="rec-head">
                <span className="rec-rank">{i + 1}</span>
                <CardName p={p} />
                <span className="rec-amt">
                  <b className="mono money">{amt ? `+${fmt(p.amount)}원` : totalRate(p)}</b>
                  {!amt && <small>{fmt(p.base)}원 결제 시 +{fmt(p.amount)}원</small>}
                </span>
              </div>
              <div className="rec-ben"><b>{p.benefit.name}</b>{!!amt && ` ${rateLabel(p.benefit)}`} · {p.remaining === Infinity ? '한도 없음' : `남은 한도 ${fmt(p.remaining)}원`}</div>
              {storesOf(p.benefit) && <div className="rec-ben">{storesOf(p.benefit)}</div>}
              {p.extras.map((x) => <div className="rec-ben" key={x.benefit.id}>＋ <b>{x.benefit.name}</b> {rateLabel(x.benefit)} 함께 받음</div>)}
              {p.payWith && <div className="rec-spend">{p.payWith}로 결제할 때 금액이에요</div>}
              {p.spendLeft !== null && <div className={`rec-spend${p.spendLeft ? '' : ' met'}`}>{p.spendLeft ? `이번 달 실적까지 ${fmt(p.spendLeft)}원 남음` : '이번 달 실적 충족 ✓'}</div>}
              {p.cautions.length > 0 && <ul className="rec-why">{p.cautions.map((x) => <li key={x} className={p.partial && x.startsWith('한도 잔여분') ? 'hot' : ''}>{x}</li>)}</ul>}
              <button type="button" className={`btn wide ${i === 0 ? 'primary' : 'ghost'}`} onClick={() => record(p)}>이 카드로 기록</button>
            </article>
          ))}
          {result.blocked.length > 0 && (
            <section>
              <div className="sec-head"><h2>지금은 못 받는 카드</h2></div>
              {result.blocked.map((p) => (
                <div className="rec off" key={p.card.id}>
                  <CardName p={p} />
                  <div className="rec-ben"><b>{p.benefit.name}</b> {rateLabel(p.benefit)} · {p.blocked.join(' · ')}</div>
                </div>
              ))}
            </section>
          )}
          {result.none.length > 0 && <div className="spend-note">맞는 혜택이 없는 카드: {result.none.map((c) => c.short).join(', ')}</div>}
        </div>
      )}
    </Sheet>
  );
}
