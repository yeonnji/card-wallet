import { thumbOf } from './lib/issuer';
import type { Card } from './lib/types';

export default function IssuerThumb({ card, small }: { card: Card; small?: boolean }) {
  const t = thumbOf(card);
  const style = { '--it-bg': t.bg, '--it-ink': t.ink } as React.CSSProperties;
  return (
    <div className={`issuer-thumb${small ? ' sm' : ''}`} aria-hidden="true" style={style}>
      <span className={`issuer-thumb-mono${t.text.length >= 5 ? ' long' : ''}`}>{t.text}</span>
      {t.sub && <span className="issuer-thumb-sub">{t.sub}</span>}
    </div>
  );
}
