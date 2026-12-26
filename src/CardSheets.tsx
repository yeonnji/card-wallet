import { useState } from 'react';
import { rateLabel, fmt } from './lib/calc';
import { SWATCHES, themeOf } from './lib/theme';
import { uid } from './lib/store';
import { CATEGORY_LABEL, CATEGORIES, guessCategory } from './lib/category';
import { updateLocal } from './lib/local';
import type { BenefitRule, Card, Category } from './lib/types';
import ReorderList from './ReorderList';
import Sheet from './Sheet';

/* ---------- 삭제 확인 팝업 ---------- */
export function DeleteModal({ card, txCount, onCancel, onCard, onAll }: {
  card: Card; txCount: number; onCancel: () => void; onCard: () => void; onAll: () => void;
}) {
  return (
    <div className="modal-scrim" onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="modal-box" role="alertdialog" aria-modal="true" aria-labelledby="del-title">
        <h4 id="del-title">카드를 삭제할까요?</h4>
        <p>‘{card.name}’ 카드를 지워요.{txCount ? ` 연결된 기록 ${txCount}건도 같이 지울 수 있어요.` : ''}</p>
        <div className="modal-btns">
          <button type="button" className="btn ghost" autoFocus onClick={onCancel}>취소</button>
          {txCount
            ? <>
                <button type="button" className="btn danger" onClick={onCard}>카드만 삭제</button>
                <button type="button" className="btn danger solid" onClick={onAll}>기록까지 삭제</button>
              </>
            : <button type="button" className="btn danger solid" onClick={onCard}>삭제</button>}
        </div>
      </div>
    </div>
  );
}

/* ---------- 카드 관리 ---------- */
export function ManageSheet({ cards, counts, onClose, onReorder, onDelete, onAdd }: {
  cards: Card[]; counts: Record<string, number>; onClose: () => void;
  onReorder: (ids: string[]) => void; onDelete: (id: string) => void; onAdd: () => void;
}) {
  return (
    <Sheet title="카드 관리" onClose={onClose}
      foot={<button type="button" className="btn primary wide" onClick={onAdd}>＋ 새 카드 추가</button>}>
      <div className="spend-note" style={{ margin: '0 0 10px' }}>카드를 꾹 눌러 끌어다 순서를 바꾸고, 오른쪽 － 버튼으로 삭제할 수 있어요.</div>
      {cards.length
        ? <ReorderList cards={cards} counts={counts} onReorder={onReorder} onDelete={onDelete} />
        : <div className="empty" style={{ marginTop: 0 }}><span className="em">💳</span><b>등록된 카드가 없어요</b><p>아래 버튼으로 새 카드를 추가해 주세요.</p></div>}
    </Sheet>
  );
}

/* ---------- 혜택 추가 도우미 ---------- */
const PRESETS: Omit<BenefitRule, 'id' | 'group' | 'note'>[] = [
  { name: '대중교통', category: 'transit', type: 'rate', rate: 0.2, limit: 2000, keywords: ['지하철', '버스'] },
  { name: '편의점', category: 'convenience', type: 'rate', rate: 0.1, limit: 2000, keywords: ['gs25', 'cu', '편의점'] },
  { name: '카페', category: 'cafe', type: 'rate', rate: 0.2, limit: 3000, minAmount: 5000, keywords: ['스타벅스', '카페', '커피'] },
  { name: '온라인쇼핑', category: 'shopping', type: 'rate', rate: 0.1, limit: 5000, keywords: ['쿠팡', '네이버쇼핑'] },
  { name: '배달', category: 'food', type: 'rate', rate: 0.1, limit: 3000, keywords: ['배민', '쿠팡이츠'] },
  { name: '통신요금', category: 'telecom', type: 'rate', rate: 0.1, limit: 5000, keywords: ['통신', 'skt', 'kt'] },
  { name: '주유', category: 'transit', type: 'rate', rate: 0.05, limit: 5000, keywords: ['주유', 'gs칼텍스', 'sk에너지'] },
  { name: '영화', category: 'culture', type: 'fixed', amount: 4000, limit: 4000, minAmount: 10000, perMonth: 1, keywords: ['cgv', '메가박스', '롯데시네마'] },
  { name: '간편결제', category: 'pay', type: 'rate', rate: 0.2, limit: 5000, minAmount: 10000, keywords: ['네이버페이', '카카오페이', '페이코'] },
];

export function Composer({ added, setAdded, existing }: { added: BenefitRule[]; setAdded: (l: BenefitRule[]) => void; existing?: BenefitRule[] }) {
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [cat, setCat] = useState<Category | ''>('');
  const [type, setType] = useState<'rate' | 'fixed' | 'tier'>('rate');
  const [val, setVal] = useState('');
  const [limit, setLimit] = useState('');
  const [min, setMin] = useState('');
  const [cnt, setCnt] = useState('');
  const [err, setErr] = useState('');
  const key = search.trim().toLowerCase();
  const list = PRESETS.filter((p) => !key || p.name.toLowerCase().includes(key));

  const addPreset = (p: (typeof PRESETS)[number]) =>
    setAdded([...added, { ...p, id: uid('b'), group: 'base', note: '', minAmount: p.minAmount ?? 0, perMonth: p.perMonth ?? 0 }]);
  const addCustom = () => {
    const v = Number(val) || 0;
    const l = Number(limit) || 0;
    if (!name.trim()) return setErr('혜택 이름을 입력해 주세요');
    if (!(v > 0)) return setErr('혜택 값을 입력해 주세요');
    if (!(l > 0)) return setErr('월 한도를 입력해 주세요');
    const b: BenefitRule = {
      id: uid('b'), group: 'base', category: cat || guessCategory(name), name: name.trim(), type, limit: l, minAmount: Number(min) || 0, perMonth: Number(cnt) || 0, keywords: [], note: '',
    };
    if (type === 'rate') b.rate = Math.min(1, v / 100);
    else b.amount = v;
    if (type === 'tier') b.tiers = [{ min: 0, amount: v }];
    setAdded([...added, b]);
    setName(''); setCat(''); setVal(''); setLimit(''); setMin(''); setCnt(''); setErr('');
  };
  const label = (b: BenefitRule) => `${rateLabel(b)} · 한도 ${b.limit === null ? '없음' : `${fmt(b.limit)}원`}`;

  return (
    <div className="composer">
      {existing && (
        <div className="field"><label>등록된 혜택</label>
          <div className="added">{existing.map((b) => <div key={b.id} className="added-row keep"><span><b>{b.name}</b> · {label(b)}</span></div>)}</div>
          <div className="spend-note" style={{ marginTop: 6 }}>아래에서 새 혜택을 더할 수 있어요.</div></div>
      )}
      <div className="field"><label htmlFor="benSearch">혜택 찾기</label>
        <input id="benSearch" type="search" placeholder="혜택 이름으로 검색 (예: 카페, 대중교통)" autoComplete="off" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="presets">
        {list.map((p) => (
          <button type="button" key={p.name} className="preset" onClick={() => addPreset(p)}>
            ＋ {p.name} <span className="mono" style={{ opacity: .6 }}>{p.type === 'rate' ? `${Math.round((p.rate ?? 0) * 100)}%` : `${fmt(p.amount ?? 0)}원`}</span>
          </button>
        ))}
        {list.length === 0 && <span className="bp-empty">검색 결과가 없어요 · 직접 입력해 주세요</span>}
      </div>
      <div className="added">
        {added.length === 0 && <div className="added-empty">아직 추가한 혜택이 없어요</div>}
        {added.map((b, i) => (
          <div key={b.id} className="added-row"><span><b>{b.name}</b> · {label(b)}</span>
            <button type="button" aria-label={`${b.name} 빼기`} onClick={() => setAdded(added.filter((_, n) => n !== i))}>×</button></div>
        ))}
      </div>
      <details className="custom"><summary>직접 입력해서 추가</summary>
        <div className="cgrid">
          <input className="full" placeholder="혜택 이름 (예: 영화)" aria-label="혜택 이름" value={name} onChange={(e) => setName(e.target.value)} />
          <CategorySelect value={cat} onChange={setCat} />
          <select aria-label="혜택 종류" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="rate">비율 캐시백 (%)</option><option value="fixed">정액 (원)</option><option value="tier">건당 정액 (원)</option>
          </select>
          <input type="number" inputMode="decimal" placeholder="값 (예: 20 또는 1000)" aria-label="값" value={val} onChange={(e) => setVal(e.target.value)} />
          <input type="number" inputMode="numeric" placeholder="월 한도 (원)" aria-label="월 한도" value={limit} onChange={(e) => setLimit(e.target.value)} />
          <input type="number" inputMode="numeric" placeholder="건당 최소 (원)" aria-label="건당 최소" value={min} onChange={(e) => setMin(e.target.value)} />
          <input type="number" inputMode="numeric" placeholder="월 횟수 (선택)" aria-label="월 횟수" value={cnt} onChange={(e) => setCnt(e.target.value)} />
        </div>
        {err && <div className="formerr">{err}</div>}
        <button type="button" className="btn ghost" onClick={addCustom}>혜택 추가</button>
      </details>
    </div>
  );
}

export function CategorySelect({ value, onChange }: { value: Category | ''; onChange: (c: Category | '') => void }) {
  return (
    <select className="full" aria-label="지출 분류" value={value} onChange={(e) => onChange(e.target.value as Category | '')}>
      <option value="">지출 분류: 이름으로 자동</option>
      {CATEGORIES.map((c) => <option key={c} value={c}>지출 분류: {CATEGORY_LABEL[c]}</option>)}
    </select>
  );
}

/* ---------- 혜택 추가 ---------- */
export function BenefitSheet({ card, onSave, onClose }: { card: Card; onSave: (list: BenefitRule[]) => void; onClose: () => void }) {
  const [added, setAdded] = useState<BenefitRule[]>([]);
  const [err, setErr] = useState('');
  return (
    <Sheet title="혜택 추가" onClose={onClose}
      foot={<button type="button" className="btn primary wide" onClick={() => (added.length ? onSave(added) : setErr('추가할 혜택을 골라 주세요.'))}>추가하기</button>}>
      <div className="spend-note" style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--ink2)' }}>{card.name}에 새 혜택을 더해요.</div>
      <Composer added={added} setAdded={setAdded} />
      {err && <div className="formerr">{err}</div>}
    </Sheet>
  );
}

/* ---------- 카드 정보 수정 ---------- */
export function EditCardSheet({ card, original, onSave, onDelete, onClose }: {
  card: Card; original?: Card['theme']; onSave: (next: Card) => void; onDelete: () => void; onClose: () => void;
}) {
  const [name, setName] = useState(card.name);
  const [issuer, setIssuer] = useState(card.issuer);
  const [target, setTarget] = useState(String(card.target || ''));
  const local = card.kind === '지역화폐';
  const [rate, setRate] = useState(String(Number(((card.benefits[0]?.rate ?? 0) * 100).toFixed(2))));
  const [charge, setCharge] = useState(String(card.chargeLimit ?? ''));
  const [theme, setTheme] = useState(card.theme);
  const [custom, setCustom] = useState(!!card.themeCustom);
  const [added, setAdded] = useState<BenefitRule[]>([]);
  const [err, setErr] = useState('');
  const submit = () => {
    if (!name.trim()) return setErr('카드 이름을 넣어 주세요.');
    if (local && !(Number(rate) > 0 && Number(rate) <= 100 && Number(charge) > 0)) return setErr('인센티브율과 한도를 입력해 주세요.');
    const base = local ? updateLocal(card, Number(rate) / 100, Number(charge)) : card;
    const key = card.groups[0]?.key ?? 'base';
    const groups = card.groups.length ? card.groups : [{ key, label: '혜택' }];
    const short = name.trim() === card.name ? card.short : name.trim().replace(/\s*(체크|신용)\s*카드$/, '').replace(/\s*카드$/, '').slice(0, 14) || name.trim();
    onSave({
      ...base, name: name.trim(), short, issuer: issuer.trim() || '내 카드', target: Math.max(0, Number(target) || 0),
      theme, themeCustom: custom, groups, benefits: [...base.benefits, ...added.map((b) => ({ ...b, group: key }))],
    });
  };
  return (
    <Sheet title="카드 정보 수정" onClose={onClose}
      foot={<>
        <button type="button" className="btn primary wide" onClick={submit}>저장</button>
        <button type="button" className="btn danger" onClick={onDelete}>삭제</button>
      </>}>
      <div className="field"><label htmlFor="cardName">카드 이름</label><input id="cardName" type="text" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="row2">
        <div className="field"><label htmlFor="cardIssuer">발급사</label><input id="cardIssuer" type="text" value={issuer} onChange={(e) => setIssuer(e.target.value)} /></div>
        {!local && <div className="field"><label htmlFor="cardTarget">전월 실적 (원)</label>
          <input id="cardTarget" type="number" inputMode="numeric" min={0} step={10000} placeholder="없으면 0" value={target} onChange={(e) => setTarget(e.target.value)} /></div>}
      </div>
      {local && (
        <div className="row2">
          <div className="field"><label htmlFor="localRate">인센티브율 (%)</label><input id="localRate" type="number" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></div>
          <div className="field"><label htmlFor="localCharge">인센티브 적용 한도 (월, 원)</label><input id="localCharge" type="number" inputMode="numeric" value={charge} onChange={(e) => setCharge(e.target.value)} /></div>
        </div>
      )}
      <div className="field"><label>카드 색</label>
        <div className="swatches">{SWATCHES.map((sw, i) => (
          <button type="button" key={sw[0]} aria-label={`색 ${i + 1}`} className={`swatch${custom && theme.c1 === sw[0] ? ' on' : ''}`}
            style={{ background: `linear-gradient(135deg, ${sw[0]}, ${sw[1]} 60%, ${sw[2]})` }} onClick={() => { setTheme(themeOf(sw)); setCustom(true); }} />
        ))}</div>
        {custom && <div style={{ marginTop: 8 }}><button type="button" className="linkbtn" onClick={() => { if (original) setTheme(original); setCustom(false); }}>기본 디자인으로</button></div>}
      </div>
      {!local && <Composer added={added} setAdded={setAdded} existing={card.benefits} />}
      {err && <div className="formerr">{err}</div>}
    </Sheet>
  );
}
