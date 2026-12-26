import { useState } from 'react';
import { fmt } from './lib/calc';
import type { CatalogCard } from './lib/catalog';
import { LOCAL_CHECKED, LOCAL_REGIONS, localFromList, localId, searchLocal, type LocalCurrency } from './lib/local';
import { matchesEntry, ownedKeys, refOf, variantCard, variantSummary } from './lib/options';
import type { Card } from './lib/types';
import Sheet from './Sheet';

function VariantList({ entry, taken, current, onPick }: {
  entry: CatalogCard; taken: Set<string>; current?: string; onPick: (key: string) => void;
}) {
  return (
    <div className="benpick variants">
      {entry.variants.map((v) => {
        const now = v.key === current;
        const has = taken.has(v.key);
        return (
          <button type="button" key={v.key} className={`bp-row${now ? ' on' : ''}`} disabled={now || has} onClick={() => onPick(v.key)}>
            <span className="bp-name stack"><span>{v.label}</span><small>{variantSummary(entry, v.key)}</small></span>
            <span className="bp-meta">{now ? '사용 중' : has ? '추가됨' : ''}</span>
          </button>
        );
      })}
    </div>
  );
}

const optionLine = (entry: CatalogCard) => {
  const labels = entry.variants.map((v) => v.label);
  return labels.length > 3 ? `${labels.slice(0, 3).join(' · ')} 외 ${labels.length - 3}` : labels.join(' · ');
};

function LocalForm({ item, onAdd }: { item: LocalCurrency; onAdd: (c: Card) => void }) {
  const [rate, setRate] = useState(String(item.ratePct));
  const [charge, setCharge] = useState(String(item.chargeLimit));
  const [err, setErr] = useState('');
  const r = Number(rate), c = Number(charge);
  const ok = r > 0 && r <= 100 && c > 0;
  return (
    <>
      <div className="opt-head">{item.name} <small>{item.region}</small></div>
      <div className="spend-note" style={{ margin: '0 0 12px' }}>{LOCAL_CHECKED}에 확인한 기본값이에요. 지역 공지와 다르면 고쳐 주세요. 추가한 뒤에도 카드 정보 수정에서 바꿀 수 있어요.{item.note && ` ${item.note}`}</div>
      <div className="row2">
        <div className="field"><label htmlFor="llr">인센티브율 (%)</label><input id="llr" type="number" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
        <div className="field"><label htmlFor="llc">인센티브 적용 한도 (월, 원)</label><input id="llc" type="number" inputMode="numeric" value={charge} onChange={(e) => setCharge(e.target.value)} /></div>
      </div>
      {ok && <div className="spend-note" style={{ margin: '0 0 12px' }}>한 달에 최대 {fmt(Math.round((c * r) / 100))}원까지 받을 수 있어요.</div>}
      {err && <div className="formerr">{err}</div>}
      <button type="button" className="btn primary wide" onClick={() => (ok ? onAdd(localFromList(item, r / 100, c)) : setErr('인센티브율과 한도를 입력해 주세요.'))}>추가</button>
    </>
  );
}

export function CatalogSheet({ catalog, owned, onPick, onCustom, onClose }: {
  catalog: CatalogCard[]; owned: Card[]; onPick: (c: Card) => void; onCustom: () => void; onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<CatalogCard | null>(null);
  const [local, setLocal] = useState(false);
  const [region, setRegion] = useState<string | null>(null);
  const [openLocal, setOpenLocal] = useState<LocalCurrency | null>(null);
  // 검색할 때는 카드와 지역화폐를 함께 찾는다
  const hits = q.trim() || !local ? catalog.filter((c) => matchesEntry(c, q)) : [];
  const { items: locals, regions } = q.trim() || local ? searchLocal(q) : { items: [], regions: [] };
  const localRow = (l: LocalCurrency, label = l.name, sub = l.region) => {
    const has = owned.some((c) => c.id === localId(l));
    return (
      <button type="button" key={l.id} className="bp-row" disabled={has} style={has ? { opacity: 0.5 } : undefined} onClick={() => setOpenLocal(l)}>
        <span className="bp-name stack"><span>{label}</span><small>{sub} · 월 {fmt(l.chargeLimit)}원까지</small></span>
        <span className="bp-meta">{has ? '추가됨' : `${l.ratePct}%`}</span>
      </button>
    );
  };
  const pick = (entry: CatalogCard, key: string) => {
    const card = variantCard(entry, key);
    if (card) onPick(card);
  };

  if (open) {
    return (
      <Sheet title="옵션 선택" onClose={onClose}>
        <button type="button" className="linkbtn" onClick={() => setOpen(null)}>← 카드 목록</button>
        <div className="opt-head">{open.name}</div>
        <VariantList entry={open} taken={ownedKeys(owned, catalog, open)} onPick={(key) => pick(open, key)} />
      </Sheet>
    );
  }

  if (openLocal) {
    return (
      <Sheet title="지역화폐 추가" onClose={onClose}>
        <button type="button" className="linkbtn" onClick={() => setOpenLocal(null)}>← {region ? `${region} 지역` : '목록'}</button>
        <LocalForm item={openLocal} onAdd={onPick} />
      </Sheet>
    );
  }

  if (region) {
    return (
      <Sheet title={`${region} 지역화폐`} onClose={onClose}>
        <button type="button" className="linkbtn" onClick={() => setRegion(null)}>← 목록</button>
        <div className="benpick" style={{ maxHeight: 400, marginTop: 10 }}>
          {LOCAL_REGIONS.find((r) => r.name === region)?.items.map((l) => localRow(l, l.region.split(' ')[1], l.name))}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="카드 추가" onClose={onClose}>
      {!q.trim() && (
        <div className="seg kind" role="group" aria-label="종류">
          <button type="button" className={local ? '' : 'on'} aria-pressed={!local} onClick={() => setLocal(false)}>카드</button>
          <button type="button" className={local ? 'on' : ''} aria-pressed={local} onClick={() => setLocal(true)}>지역화폐</button>
        </div>
      )}
      <div className="field"><label htmlFor="cq">검색</label>
        <input id="cq" type="text" placeholder={local ? '지역 또는 지역화폐 이름' : '카드 이름, 카드사, 지역화폐'} value={q} onChange={(e) => setQ(e.target.value)} autoFocus autoComplete="off" /></div>
      <div className="benpick" style={{ maxHeight: 340 }}>
        {hits.length + locals.length + regions.length === 0 && <div className="bp-empty">검색 결과가 없어요. 아래에서 직접 카드를 만들 수 있어요.</div>}
        {hits.map((c) => {
          const count = c.variants.length;
          const have = ownedKeys(owned, catalog, c).size;
          const full = have >= count;
          const first = variantCard(c, c.variants[0].key)!;
          return (
            <button type="button" key={c.id} className="bp-row" disabled={full} style={full ? { opacity: 0.5 } : undefined}
              onClick={() => (count > 1 ? setOpen(c) : pick(c, c.variants[0].key))}>
              <span className="bp-name stack">
                <span>{c.name}{count > 1 && <em>옵션 {count}개</em>}{!c.sourceUrl && <em className="warn">확인 전</em>}</span>
                <small>{c.issuer} · {c.kind} · {count > 1 ? optionLine(c) : `혜택 ${first.benefits.length}개`}</small>
              </span>
              <span className="bp-meta">{full ? '추가됨' : have ? `${have}/${count} 추가됨` : first.target ? `실적 ${fmt(first.target)}원` : '실적 없음'}</span>
            </button>
          );
        })}
        {locals.map((l) => localRow(l, l.name, `${l.region} · 지역화폐`))}
        {regions.map((r) => {
          // 한 곳뿐인 지역은 바로 고른다
          if (r.items.length === 1) return localRow(r.items[0], local ? r.name : `${r.name} 지역화폐`, r.items[0].name);
          const have = r.items.filter((l) => owned.some((c) => c.id === localId(l))).length;
          return (
            <button type="button" key={r.name} className="bp-row" onClick={() => setRegion(r.name)}>
              <span className="bp-name stack"><span>{r.name}{!local && ' 지역화폐'}</span><small>{r.items.slice(0, 3).map((l) => l.region.split(' ')[1]).join(' · ')}{r.items.length > 3 && ' 등'}{have > 0 && ` · ${have}개 추가됨`}</small></span>
              <span className="bp-meta">{r.items.length}곳 ›</span>
            </button>
          );
        })}
      </div>
      <details className="custom" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) onCustom(); }}>
        <summary>목록에 없는 카드·지역화폐 직접 만들기</summary>
      </details>
    </Sheet>
  );
}

export function OptionSheet({ card, catalog, owned, onPick, onClose }: {
  card: Card; catalog: CatalogCard[]; owned: Card[]; onPick: (key: string) => void; onClose: () => void;
}) {
  const ref = refOf(card, catalog);
  if (!ref) return null;
  const others = ownedKeys(owned.filter((c) => c.id !== card.id), catalog, ref.entry);
  return (
    <Sheet title="옵션 변경" onClose={onClose}>
      <div className="spend-note" style={{ margin: '0 0 10px' }}>혜택 규칙만 바뀌고, 결제 기록과 카드 색·순서는 그대로예요.</div>
      <VariantList entry={ref.entry} taken={others} current={ref.key} onPick={onPick} />
    </Sheet>
  );
}
