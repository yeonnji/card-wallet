import { useEffect, useRef } from 'react';

const TYPING = 'textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=date])';

export default function Sheet({ title, onClose, children, foot, tall }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  // 휴대폰 키보드는 화면을 줄이지 않고 덮는다. 보이는 영역에 맞춰 창을 키보드 위에 둔다
  useEffect(() => {
    const vv = window.visualViewport;
    const sheet = ref.current;
    if (!vv || !sheet) return;
    let timer = 0;
    let height = vv.height;
    // 입력 중인 칸을 제목 바로 아래로 옮긴다
    const reveal = () => {
      const body = bodyRef.current;
      const el = document.activeElement;
      if (!body || !el || !body.contains(el) || !el.matches(TYPING) || !sheet.hasAttribute('data-kb')) return;
      const head = body.querySelector('.shead')?.getBoundingClientRect().height ?? 0;
      const top = (el.closest('.field') ?? el).getBoundingClientRect().top - body.getBoundingClientRect().top;
      body.scrollTop += top - head - 8;
    };
    const revealSoon = () => { window.clearTimeout(timer); timer = window.setTimeout(reveal, 120); };
    const fit = () => {
      if (!ref.current || vv.scale > 1.01) return; // 확대해서 볼 때는 그대로 둔다
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      ref.current.style.setProperty('--kb', `${Math.round(covered)}px`);
      ref.current.style.setProperty('--vh', `${Math.round(vv.height)}px`);
      ref.current.toggleAttribute('data-kb', covered > 120);
      if (vv.height < height) revealSoon(); // 키보드가 올라온 순간에만. 직접 스크롤한 위치는 건드리지 않는다
      height = vv.height;
    };
    fit();
    vv.addEventListener('resize', fit);
    vv.addEventListener('scroll', fit);
    sheet.addEventListener('focusin', revealSoon);
    return () => { window.clearTimeout(timer); sheet.removeEventListener('focusin', revealSoon); vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, []);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section ref={ref} className={`sheet${tall ? ' tall' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        <div className="sheet-body" ref={bodyRef}>
          <div className="shead"><h3>{title}</h3><button type="button" className="x" aria-label="닫기" onClick={onClose}>✕</button></div>
          {children}
        </div>
        {foot && <div className="sheet-foot">{foot}</div>}
      </section>
    </>
  );
}
