import { useEffect, useRef, useState } from 'react';
import IssuerThumb from './IssuerThumb';
import { moveItem } from './lib/calc';
import type { Card } from './lib/types';

const HOLD_MS = 240;

/** 카드를 꾹 눌러(또는 ≡ 손잡이를 잡고) 끌어서 순서를 바꾸는 목록. 오른쪽 － 버튼은 삭제 요청 */
export default function ReorderList({ cards, counts, onReorder, onDelete }: {
  cards: Card[]; counts: Record<string, number>; onReorder: (ids: string[]) => void; onDelete: (id: string) => void;
}) {
  const [drag, setDrag] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const ids = useRef<string[]>([]);
  const dragging = useRef<string | null>(null);
  const stop = useRef<() => void>(() => {});
  ids.current = cards.map((c) => c.id);

  // 끄는 동안에만 화면 스크롤을 막는다. passive 가 아니어야 해서 직접 등록
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const block = (e: TouchEvent) => { if (dragging.current) e.preventDefault(); };
    el.addEventListener('touchmove', block, { passive: false });
    return () => { el.removeEventListener('touchmove', block); stop.current(); };
  }, []);

  const move = (id: string, to: number) => {
    const from = ids.current.indexOf(id);
    if (from < 0 || from === to) return;
    ids.current = moveItem(ids.current, from, to);
    onReorder(ids.current);
  };

  const onPointerDown = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.mgr-del-circle')) return;
    stop.current();
    const start = { x: e.clientX, y: e.clientY };
    const el = () => list.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) ?? null;
    let grab = 0;
    // 손가락 위치를 따라 카드가 움직이게: 원래 자리 기준으로 얼마나 떨어졌는지를 transform 으로 준다
    const follow = (y: number) => {
      const node = el();
      if (!node) return;
      node.style.transform = '';
      const natural = node.getBoundingClientRect().top;
      node.style.transform = `translateY(${y - grab - natural}px) scale(1.02)`;
    };
    const lift = () => {
      dragging.current = id; setDrag(id); navigator.vibrate?.(15);
      grab = start.y - (el()?.getBoundingClientRect().top ?? start.y);
      follow(start.y);
    };
    const handle = !!(e.target as HTMLElement).closest('.mgr-handle');
    const timer = handle ? 0 : window.setTimeout(lift, HOLD_MS);
    if (handle) lift();
    const onMove = (ev: PointerEvent) => {
      if (!dragging.current) {
        // 누르기 전에 움직이면 스크롤하려는 것
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 8) stop.current();
        return;
      }
      const rows = [...(list.current?.children ?? [])];
      const to = rows.filter((r) => {
        const b = r.getBoundingClientRect();
        return (r as HTMLElement).dataset.id !== id && ev.clientY > b.top + b.height / 2;
      }).length;
      move(id, to);
      follow(ev.clientY);
      requestAnimationFrame(() => dragging.current && follow(ev.clientY));
    };
    stop.current = () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop.current);
      window.removeEventListener('pointercancel', stop.current);
      dragging.current = null;
      const node = el();
      if (node) node.style.transform = '';
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop.current);
    window.addEventListener('pointercancel', stop.current);
  };

  return (
    <ul className="mgr-list" ref={list}>
      {cards.map((c, i) => (
        <li key={c.id} data-id={c.id} tabIndex={0} className={`mgr-item${drag === c.id ? ' dragging' : ''}`}
          onPointerDown={(e) => onPointerDown(e, c.id)} onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            move(c.id, i + (e.key === 'ArrowUp' ? -1 : 1));
          }}>
          <div className="mgr-row">
            <span className="mgr-handle" aria-hidden="true">≡</span>
            <IssuerThumb card={c} small />
            <div className="mgr-info">
              <b>{c.name}{c.tag ? ` · ${c.tag}` : ''}</b>
              <span>{c.issuer} · 혜택 {c.benefits.length}개{counts[c.id] ? ` · 기록 ${counts[c.id]}건` : ''}</span>
            </div>
            <button type="button" className="mgr-del-circle" aria-label={`${c.name} 삭제`} onClick={() => onDelete(c.id)}><i /></button>
          </div>
        </li>
      ))}
    </ul>
  );
}
