import { Accounts, AccountEdit, Categories, CategoryEdit } from './Manage';
import { Backup } from './Backup';
import { Budgets } from './Budgets';
import { DebtDetail, Debts } from './Debts';
import { Home } from './Home';
import { KeyboardTest } from './KeyboardTest';
import type { Route } from './routes';
import { GoalDetail, GoalEdit, Savings } from './Savings';
import { PaydayPicker, Settings } from './Settings';
import { Stats } from './Stats';
import { Transactions } from './Transactions';
import { TxList } from './TxList';

export function RouteView({ route }: { route: Route }) {
  switch (route.name) {
    case 'root':
      return { home: <Home />, transactions: <Transactions />, stats: <Stats />, savings: <Savings />, settings: <Settings /> }[route.tab];
    case 'accounts':
      return <Accounts />;
    case 'kbdTest':
      return <KeyboardTest />;
    case 'account':
      return <AccountEdit id={route.id} />;
    case 'categories':
      return <Categories />;
    case 'category':
      return <CategoryEdit id={route.id} kind={route.kind} />;
    case 'budgets':
      return <Budgets />;
    case 'debts':
      return <Debts />;
    case 'debt':
      return <DebtDetail id={route.id} />;
    case 'goal':
      return <GoalDetail id={route.id} />;
    case 'goalEdit':
      return <GoalEdit id={route.id} />;
    case 'backup':
      return <Backup />;
    case 'payday':
      return <PaydayPicker />;
    case 'txList':
      return <TxList title={route.title} filter={route.filter} />;
  }
}
