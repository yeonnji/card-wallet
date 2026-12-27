import { useEffect, useRef } from 'react';

export default function Sheet({ title, onClose, children, foot, tall }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  // 휴대폰 키보드는 화면을 줄이지 않고 덮는다. 보이는 영역에 맞춰 창을 키보드 위에 둔다
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      if (!ref.current || vv.scale > 1.01) return; // 확대해서 볼 때는 그대로 둔다
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      ref.current.style.setProperty('--kb', `${Math.round(covered)}px`);
      ref.current.style.setProperty('--vh', `${Math.round(vv.height)}px`);
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section ref={ref} className={`sheet${tall ? ' tall' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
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
