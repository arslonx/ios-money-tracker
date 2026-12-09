import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { deleteTransaction, restoreDeleted } from '../db/repo';
import { formatKRW } from '../domain/money';
import type { Transaction } from '../domain/types';
import { useStore, type Store } from '../state/store';
import { useUI } from '../state/ui';
import { CategoryIcon } from './bits';

export function describeTx(s: Store, tx: Transaction) {
  const acc = s.accountById.get(tx.accountId)?.name ?? 'Deleted account';
  if (tx.type === 'transfer') {
    const to = tx.toAccountId ? (s.accountById.get(tx.toAccountId)?.name ?? 'Deleted account') : '?';
    const toSavings = tx.toAccountId ? s.savingsIds.has(tx.toAccountId) && !s.savingsIds.has(tx.accountId) : false;
    const fromSavings = tx.toAccountId ? s.savingsIds.has(tx.accountId) && !s.savingsIds.has(tx.toAccountId) : false;
    const goal = tx.goalId ? s.goalById.get(tx.goalId)?.name : undefined;
    return {
      icon: { icon: toSavings ? '💰' : fromSavings ? '🏧' : '🔁', color: toSavings ? '#34C759' : fromSavings ? '#FF9500' : '#8E8E93' },
      title: toSavings ? (goal ? `Saved for ${goal}` : 'Saved') : fromSavings ? (goal ? `Taken from ${goal}` : 'Taken from savings') : 'Transfer',
      sub: `${acc} → ${to}`,
      sign: 0 as const,
    };
  }
  if (tx.type === 'debt') {
    const person = (tx.debtId && s.debtById.get(tx.debtId)?.person) || 'Someone';
    const map = {
      lend: { title: `Lent to ${person}`, sign: -1 as const, icon: '🤝' },
      borrow: { title: `Borrowed from ${person}`, sign: 1 as const, icon: '🤝' },
      collect: { title: `${person} paid you back`, sign: 1 as const, icon: '💸' },
      repay: { title: `Paid back ${person}`, sign: -1 as const, icon: '💸' },
    }[tx.debtAction ?? 'lend'];
    return { icon: { icon: map.icon, color: '#5856D6' }, title: map.title, sub: acc, sign: map.sign };
  }
  const cat = tx.categoryId ? s.categoryById.get(tx.categoryId) : undefined;
  return {
    icon: cat ?? { icon: tx.type === 'income' ? '💰' : '📦', color: '#8E8E93' },
    title: cat?.name ?? (tx.type === 'income' ? 'Income' : 'Expense'),
    sub: acc,
    sign: tx.type === 'income' ? (1 as const) : (-1 as const),
  };
}

const ACTION_W = 88;

export function TxRow({ tx, swipe = true }: { tx: Transaction; swipe?: boolean }) {
  const s = useStore();
  const ui = useUI();
  const d = describeTx(s, tx);
  const x = useMotionValue(0);
  const actionOpacity = useTransform(x, [-ACTION_W, -20, 0], [1, 0.4, 0]);

  const amountText = d.sign > 0 ? formatKRW(tx.amount, { sign: true }) : d.sign < 0 ? `-${formatKRW(tx.amount)}` : formatKRW(tx.amount);
  const amountClass = tx.type === 'income' || (tx.type === 'debt' && d.sign > 0) ? 'income' : d.sign === 0 ? 'neutral' : '';

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const open = info.offset.x < -ACTION_W / 2 || info.velocity.x < -400;
    void animate(x, open ? -ACTION_W : 0, { type: 'spring', damping: 30, stiffness: 400 });
  };

  const remove = async () => {
    const deleted = await deleteTransaction(tx.id);
    if (deleted) ui.toast('Entry deleted', { label: 'Undo', run: () => void restoreDeleted(deleted) });
  };

  const row = (
    <motion.button
      className="cell with-icon tx-row"
      style={swipe ? { x } : undefined}
      drag={swipe ? 'x' : false}
      dragDirectionLock
      dragConstraints={{ left: -ACTION_W, right: 0 }}
      dragElastic={{ left: 0.15, right: 0 }}
      onDragEnd={onDragEnd}
      onClick={() => {
        if (x.get() < -4) {
          void animate(x, 0, { type: 'spring', damping: 30, stiffness: 400 });
          return;
        }
        ui.openEntry({ editId: tx.id });
      }}
    >
      <CategoryIcon category={d.icon} />
      <span className="main">
        <span className="title ellipsis">{d.title}</span>
        <span className="sub ellipsis">{tx.note || d.sub}</span>
      </span>
      <span className={`amount num ${amountClass}`}>{amountText}</span>
    </motion.button>
  );

  if (!swipe) return <div className="cell-wrap">{row}</div>;
  return (
    <div className="cell-wrap swipe-wrap">
      <motion.button className="swipe-action" style={{ opacity: actionOpacity }} onClick={remove}>
        Delete
      </motion.button>
      {row}
    </div>
  );
}
