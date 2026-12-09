import type { Account, Category } from './types';

export const IOS_COLORS = {
  red: '#FF3B30', orange: '#FF9500', yellow: '#FFCC00', green: '#34C759', mint: '#00C7BE', teal: '#30B0C7',
  cyan: '#32ADE6', blue: '#007AFF', indigo: '#5856D6', purple: '#AF52DE', pink: '#FF2D55', brown: '#A2845E', gray: '#8E8E93',
} as const;

export const COLOR_CHOICES = Object.values(IOS_COLORS);

type Seed<T> = Omit<T, 'order' | 'createdAt'>;

export const DEFAULT_ACCOUNTS: Seed<Account>[] = [
  { id: 'acc-card', name: 'Bank card', kind: 'card', openingBalance: 0 },
  { id: 'acc-savings', name: 'Savings account', kind: 'savings', openingBalance: 0 },
];

export const DEFAULT_CATEGORIES: Seed<Category>[] = [
  { id: 'cat-food', name: 'Food', kind: 'expense', icon: '🍜', color: IOS_COLORS.orange },
  { id: 'cat-cafe', name: 'Cafe', kind: 'expense', icon: '☕️', color: IOS_COLORS.brown },
  { id: 'cat-groceries', name: 'Groceries', kind: 'expense', icon: '🛒', color: IOS_COLORS.green },
  { id: 'cat-transport', name: 'Transport', kind: 'expense', icon: '🚇', color: IOS_COLORS.blue },
  { id: 'cat-bills', name: 'Bills', kind: 'expense', icon: '🧾', color: IOS_COLORS.indigo },
  { id: 'cat-housing', name: 'Housing', kind: 'expense', icon: '🏠', color: IOS_COLORS.teal },
  { id: 'cat-shopping', name: 'Shopping', kind: 'expense', icon: '🛍️', color: IOS_COLORS.pink },
  { id: 'cat-health', name: 'Health', kind: 'expense', icon: '💊', color: IOS_COLORS.red },
  { id: 'cat-fun', name: 'Entertainment', kind: 'expense', icon: '🎬', color: IOS_COLORS.purple },
  { id: 'cat-subs', name: 'Subscriptions', kind: 'expense', icon: '📱', color: IOS_COLORS.cyan },
  { id: 'cat-gifts', name: 'Gifts', kind: 'expense', icon: '🎁', color: IOS_COLORS.yellow },
  { id: 'cat-other', name: 'Other', kind: 'expense', icon: '📦', color: IOS_COLORS.gray },
  { id: 'cat-salary', name: 'Salary', kind: 'income', icon: '💼', color: IOS_COLORS.green },
  { id: 'cat-bonus', name: 'Bonus', kind: 'income', icon: '✨', color: IOS_COLORS.yellow },
  { id: 'cat-side', name: 'Side income', kind: 'income', icon: '💡', color: IOS_COLORS.mint },
  { id: 'cat-refund', name: 'Refund', kind: 'income', icon: '↩️', color: IOS_COLORS.blue },
  { id: 'cat-other-income', name: 'Other income', kind: 'income', icon: '💰', color: IOS_COLORS.gray },
];

export const EMOJI_CHOICES = [
  '🍜', '🍔', '🍣', '☕️', '🍺', '🛒', '🚇', '🚕', '⛽️', '✈️', '🧾', '💡', '🏠', '🛍️', '👕', '💄', '💊', '🏥', '🏋️', '🎬',
  '🎮', '🎵', '📚', '🎓', '📱', '💻', '🎁', '🐶', '👶', '💇', '🧴', '🔧', '📦', '💼', '✨', '💰', '↩️', '🏦', '🐷', '🎯',
  '🚗', '🏖️', '💍', '🎉', '🌱', '❤️',
];
