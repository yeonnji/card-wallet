import { useState } from 'react';
import { fmt } from './lib/calc';
import type { CatalogCard } from './lib/catalog';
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

export function CatalogSheet({ catalog, owned, onPick, onCustom, onClose }: {
  catalog: CatalogCard[]; owned: Card[]; onPick: (c: Card) => void; onCustom: () => void; onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<CatalogCard | null>(null);
  const hits = catalog.filter((c) => matchesEntry(c, q));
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

  return (
    <Sheet title="카드 추가" onClose={onClose}>
      <div className="field"><label htmlFor="cq">카드 검색</label>
        <input id="cq" type="text" placeholder="카드 이름, 카드사, 옵션명" value={q} onChange={(e) => setQ(e.target.value)} autoFocus autoComplete="off" /></div>
      <div className="benpick" style={{ maxHeight: 340 }}>
        {hits.length === 0 && <div className="bp-empty">검색 결과가 없어요. 아래에서 직접 카드를 만들 수 있어요.</div>}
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
