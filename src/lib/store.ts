import type { Card, Transaction } from './types';

const KEY = 'card-wallet:v1';

export type State = { cards: Card[]; txs: Transaction[] };
export const emptyState = (): State => ({ cards: [], txs: [] });

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return sanitize(JSON.parse(raw)) ?? emptyState();
  } catch {
    return emptyState();
  }
}

export function save(s: State) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장 공간 부족 등 */ }
}

export function sanitize(o: unknown): State | null {
  const x = o as Partial<State> | null;
  if (!x || !Array.isArray(x.cards) || !Array.isArray(x.txs)) return null;
  return { cards: x.cards as Card[], txs: x.txs as Transaction[] };
}

export function exportJSON(s: State): string {
  return JSON.stringify({ app: 'card-wallet', version: 1, exportedAt: new Date().toISOString(), ...s }, null, 2);
}

export function merge(a: State, b: State): State {
  const cards = [...a.cards];
  b.cards.forEach((c) => { if (!cards.some((x) => x.id === c.id)) cards.push(c); });
  const txs = [...a.txs];
  b.txs.forEach((t) => { if (!txs.some((x) => x.id === t.id)) txs.push(t); });
  return { cards, txs };
}

export const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
