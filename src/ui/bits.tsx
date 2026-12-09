import type { ReactNode } from 'react';
import type { BudgetState } from '../domain/budgets';
import type { Category } from '../domain/types';
import { IconChevron } from './icons';

export function CategoryIcon({ category, size }: { category?: Pick<Category, 'icon' | 'color'>; size?: 'lg' }) {
  const color = category?.color ?? '#8E8E93';
  return (
    <span className={`icon-badge round${size ? ` ${size}` : ''}`} style={{ background: `color-mix(in srgb, ${color} 22%, transparent)` }}>
      {category?.icon ?? '❔'}
    </span>
  );
}

export function GlyphBadge({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="icon-badge" style={{ background: color }}>
      {children}
    </span>
  );
}

export function Chevron() {
  return <IconChevron className="chev" />;
}

export function Progress({ ratio, state = 'ok', thick, color }: { ratio: number; state?: BudgetState; thick?: boolean; color?: string }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div className={`progress ${state}${thick ? ' thick' : ''}`} role="progressbar" aria-valuenow={Math.round(pct)}>
      <div style={{ width: `${pct}%`, ...(color ? { background: color } : {}) }} />
    </div>
  );
}

export function Section({ header, footer, children, big, action }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; big?: boolean; action?: ReactNode }) {
  return (
    <section className="section">
      {(header || action) && (
        <div className={`section-header${big ? ' big' : ''}`}>
          <span>{header}</span>
          {action}
        </div>
      )}
      {children}
      {footer && <div className="section-footer">{footer}</div>}
    </section>
  );
}

export function Empty({ emoji, title, children, action }: { emoji: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="emoji">{emoji}</div>
      <div className="t">{title}</div>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
