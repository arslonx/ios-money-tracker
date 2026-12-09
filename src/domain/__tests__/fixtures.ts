import type { Transaction } from '../types';

let seq = 0;
export function tx(partial: Partial<Transaction> & Pick<Transaction, 'type' | 'amount' | 'date'>): Transaction {
  seq += 1;
  return { id: `t${seq}`, accountId: 'card', note: '', createdAt: seq, updatedAt: seq, ...partial };
}
export const SAVINGS = new Set(['sav']);
