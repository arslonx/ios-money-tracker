import { motion } from 'framer-motion';
import { useState } from 'react';
import { formatCompactKRW, formatKRW } from '../domain/money';

/** Rounded "nice" axis maximum and tick step for 0-based charts. */
export function niceScale(max: number, ticks = 3): { max: number; step: number } {
  if (max <= 0) return { max: 1, step: 1 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return { max: step * Math.ceil(max / step), step };
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, total, onSelect }: { slices: DonutSlice[]; total: number; onSelect: (id: string) => void }) {
  const size = 200;
  const r = 80;
  const stroke = 26;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0; // 2px surface gap between segments
  let offset = 0;
  return (
    <div className="donut-wrap chart">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Spending by category">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--fill-3)" strokeWidth={stroke} />
        {slices.map((s, i) => {
          const len = (s.value / total) * c;
          const dash = Math.max(0.5, len - gap);
          const el = (
            <circle
              key={s.id}
              className="donut-seg"
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={stroke}
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              onClick={() => onSelect(s.id)}
              style={{ cursor: 'pointer', animationDelay: `${i * 30}ms` }}
            >
              <title>{`${s.label}: ${formatKRW(s.value)}`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="donut-center">
        <div className="k">Spent</div>
        <div className="v num">{formatKRW(total)}</div>
      </div>
    </div>
  );
}

export interface TrendPoint {
  key: string;
  label: string;
  income: number;
  expense: number;
}

export function TrendBars({ points, selected, onSelect }: { points: TrendPoint[]; selected: string; onSelect: (key: string) => void }) {
  const W = 340;
  const H = 160;
  const padL = 40;
  const padB = 20;
  const { max, step } = niceScale(Math.max(...points.map((p) => Math.max(p.income, p.expense)), 0));
  const plotW = W - padL;
  const plotH = H - padB;
  const groupW = plotW / points.length;
  const barW = Math.min(16, (groupW - 14) / 2);
  const y = (v: number) => plotH - (v / max) * plotH;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const sel = points.find((p) => p.key === selected) ?? points[points.length - 1]!;

  const bar = (x: number, v: number, color: string, faded: boolean) => {
    const h = Math.max(v > 0 ? 2 : 0, plotH - y(v));
    const rr = Math.min(4, h / 2, barW / 2);
    // Rounded top only; flat on the baseline.
    const d = `M${x},${plotH} v${-(h - rr)} q0,${-rr} ${rr},${-rr} h${barW - 2 * rr} q${rr},0 ${rr},${rr} v${h - rr} Z`;
    return <motion.path d={d} fill={color} initial={false} animate={{ opacity: faded ? 0.35 : 1 }} />;
  };

  return (
    <div className="chart">
      <div className="chart-readout">
        <div>
          <div className="k"><span className="legend-dot" style={{ background: 'var(--chart-income)' }} />Income</div>
          <div className="v num">{formatKRW(sel.income)}</div>
        </div>
        <div>
          <div className="k"><span className="legend-dot" style={{ background: 'var(--chart-spend)' }} />Spending</div>
          <div className="v num">{formatKRW(sel.expense)}</div>
        </div>
        <div>
          <div className="k">Difference</div>
          <div className={`v num${sel.income - sel.expense < 0 ? ' neg' : ''}`}>{formatKRW(sel.income - sel.expense, { sign: true })}</div>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Income and spending by month">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={padL} x2={W} y1={y(t)} y2={y(t)} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end">{formatCompactKRW(t).replace('₩', '')}</text>
          </g>
        ))}
        {points.map((p, i) => {
          const gx = padL + i * groupW;
          const cx = gx + groupW / 2;
          const faded = p.key !== sel.key;
          return (
            <g key={p.key} onClick={() => onSelect(p.key)} style={{ cursor: 'pointer' }}>
              <rect className="hit" x={gx} y={0} width={groupW} height={H} />
              {bar(cx - barW - 1, p.income, 'var(--chart-income)', faded)}
              {bar(cx + 1, p.expense, 'var(--chart-spend)', faded)}
              <text x={cx} y={H - 4} textAnchor="middle" style={{ fontWeight: faded ? 400 : 600, fill: faded ? undefined : 'var(--label)' }}>
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export interface LinePoint {
  key: string;
  label: string;
  value: number;
}

export function AreaLine({ points, color = 'var(--chart-income)', caption }: { points: LinePoint[]; color?: string; caption: string }) {
  const W = 340;
  const H = 150;
  const padL = 40;
  const padB = 20;
  const padT = 8;
  const [active, setActive] = useState(points.length - 1);
  const values = points.map((p) => p.value);
  const minV = Math.min(0, ...values);
  const { max, step } = niceScale(Math.max(...values, 0) - minV);
  const plotW = W - padL - 8;
  const plotH = H - padB - padT;
  const x = (i: number) => padL + 4 + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => padT + plotH - ((v - minV) / max) * plotH;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join(' ');
  const area = `${line} L${x(points.length - 1)},${y(minV)} L${x(0)},${y(minV)} Z`;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => minV + i * step);
  const a = points[Math.min(active, points.length - 1)]!;

  const pick = (clientX: number, el: SVGSVGElement) => {
    const rect = el.getBoundingClientRect();
    const vx = ((clientX - rect.left) / rect.width) * W;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - vx) < Math.abs(x(best) - vx)) best = i;
    });
    setActive(best);
  };

  return (
    <div className="chart">
      <div className="chart-readout">
        <div>
          <div className="k">{caption} · {a.label}</div>
          <div className="v num">{formatKRW(a.value)}</div>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={caption}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerMove={(e) => e.buttons && pick(e.clientX, e.currentTarget)}
        style={{ touchAction: 'pan-y' }}
      >
        <defs>
          <linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity="0.25" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={padL} x2={W} y1={y(t)} y2={y(t)} />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end">{formatCompactKRW(t).replace('₩', '')}</text>
          </g>
        ))}
        <path d={area} fill="url(#area-fill)" />
        <motion.path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: 'easeOut' }} />
        <line x1={x(active)} x2={x(active)} y1={padT} y2={padT + plotH} stroke="var(--label-3)" strokeWidth={1} strokeDasharray="3 3" />
        <circle cx={x(active)} cy={y(a.value)} r={5} fill={color} stroke="var(--cell)" strokeWidth={2} />
        {points.map((p, i) =>
          (points.length - 1 - i) % Math.ceil(points.length / 6) === 0 ? (
            <text key={p.key} x={x(i)} y={H - 4} textAnchor="middle">
              {p.label}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}
