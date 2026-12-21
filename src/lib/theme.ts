import type { Theme } from './types';

/** [c1, c2, d1, 글자색] */
export const SWATCHES: [string, string, string, string][] = [
  ['#2E7CF6', '#0B54C9', '#08265F', '#FFFFFF'], ['#FFE24D', '#F5B301', '#232529', '#191713'],
  ['#2FBF8F', '#0E7C5A', '#06302A', '#FFFFFF'], ['#FF7A59', '#D23B2A', '#4A130C', '#FFFFFF'],
  ['#8B6CF0', '#5B3CC4', '#241257', '#FFFFFF'], ['#9AA0AA', '#5C5F66', '#2A2D34', '#FFFFFF'],
  ['#F78FB3', '#D6457A', '#4A1028', '#FFFFFF'], ['#3A3D45', '#1C1F25', '#0B0C0F', '#FFFFFF'],
];

export function themeOf([c1, c2, d1, ink]: [string, string, string, string]): Theme {
  const light = ink === '#FFFFFF';
  return {
    c1, c2, d1, ink,
    sub: light ? 'rgba(255,255,255,.72)' : 'rgba(25,23,19,.62)',
    wire: light ? 'rgba(255,255,255,.10)' : 'rgba(20,20,20,.09)',
  };
}
