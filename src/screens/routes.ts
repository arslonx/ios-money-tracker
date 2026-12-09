import type { TxFilter } from '../domain/ledger';
import type { CategoryKind, ID } from '../domain/types';

export type TabId = 'home' | 'transactions' | 'stats' | 'savings' | 'settings';

export type Route =
  | { name: 'root'; tab: TabId }
  | { name: 'accounts' }
  | { name: 'account'; id?: ID }
  | { name: 'categories' }
  | { name: 'category'; id?: ID; kind: CategoryKind }
  | { name: 'budgets' }
  | { name: 'debts' }
  | { name: 'debt'; id: ID }
  | { name: 'goal'; id: ID }
  | { name: 'goalEdit'; id?: ID }
  | { name: 'backup' }
  | { name: 'payday' }
  | { name: 'kbdTest' }
  | { name: 'txList'; title: string; filter: TxFilter };
