import type { Card } from './types';

type IssuerStyle = { match: RegExp; bg: string; ink: string; label: string; mono: string };

/** 카드사 로고 자리에 쓰는 색과 글자 */
const ISSUERS: IssuerStyle[] = [
  { match: /kb|국민/i, bg: 'linear-gradient(135deg,#FFE24D,#F5B301)', ink: '#3B2F23', label: 'KB국민', mono: 'KB' },
  { match: /mg|새마을/i, bg: 'linear-gradient(135deg,#2E7CF6,#0B54C9)', ink: '#FFFFFF', label: 'MG새마을', mono: 'MG' },
  { match: /토스|toss/i, bg: 'linear-gradient(135deg,#1B64FF,#0046CC)', ink: '#FFFFFF', label: '토스뱅크', mono: 'toss' },
  { match: /신한/i, bg: 'linear-gradient(135deg,#1A65FF,#0039C6)', ink: '#FFFFFF', label: '신한카드', mono: '신한' },
  { match: /삼성/i, bg: 'linear-gradient(135deg,#2140C4,#1428A0)', ink: '#FFFFFF', label: '삼성카드', mono: 'SAMSUNG' },
  { match: /현대/i, bg: 'linear-gradient(135deg,#2B2F38,#111318)', ink: '#F7F4EC', label: '현대카드', mono: 'Hyundai' },
  { match: /롯데/i, bg: 'linear-gradient(135deg,#EB4438,#B81D13)', ink: '#FFFFFF', label: '롯데카드', mono: 'LOTTE' },
  { match: /하나/i, bg: 'linear-gradient(135deg,#00A39E,#007577)', ink: '#FFFFFF', label: '하나카드', mono: '하나' },
  { match: /우리/i, bg: 'linear-gradient(135deg,#1E8AE0,#005AA7)', ink: '#FFFFFF', label: '우리카드', mono: '우리' },
  { match: /nh|농협/i, bg: 'linear-gradient(135deg,#18B35B,#007E37)', ink: '#FFFFFF', label: 'NH농협', mono: 'NH' },
  { match: /bc|비씨/i, bg: 'linear-gradient(135deg,#F03A47,#C40014)', ink: '#FFFFFF', label: 'BC카드', mono: 'BC' },
  { match: /ibk|기업/i, bg: 'linear-gradient(135deg,#1A6ED8,#004EA2)', ink: '#FFFFFF', label: 'IBK기업', mono: 'IBK' },
  { match: /카카오/i, bg: 'linear-gradient(135deg,#FFE838,#F5CE00)', ink: '#1E1E1E', label: '카카오뱅크', mono: 'kakao' },
  { match: /케이|kbank|k뱅크/i, bg: 'linear-gradient(135deg,#2B2B9E,#0F0F70)', ink: '#FFFFFF', label: '케이뱅크', mono: 'Kbank' },
  { match: /네이버/, bg: 'linear-gradient(135deg,#03C75A,#029A46)', ink: '#FFFFFF', label: '네이버페이', mono: 'N' },
  { match: /KG|모빌/, bg: 'linear-gradient(135deg,#E8414B,#B81F3A)', ink: '#FFFFFF', label: '모빌', mono: 'KG' },
];

export type Thumb = { bg: string; ink: string; text: string; sub: string };

/** 직접 고른 색이 있으면 그 색, 없으면 카드사 색, 모르는 카드사면 카드 테마 색 */
export function thumbOf(c: Pick<Card, 'issuer' | 'theme' | 'themeCustom'>): Thumb {
  const issuer = String(c.issuer || '').trim();
  const st = c.themeCustom ? null : ISSUERS.find((s) => s.match.test(issuer)) ?? null;
  const fallbackSub = issuer.replace(/카드$/, '') || '내 카드';
  const sub = st ? st.label : fallbackSub;
  return {
    bg: st ? st.bg : `linear-gradient(135deg,${c.theme.c1},${c.theme.c2})`,
    ink: st ? st.ink : c.theme.ink,
    text: st ? st.mono : sub.slice(0, 2),
    sub: st && st.mono !== sub ? sub : '',
  };
}
