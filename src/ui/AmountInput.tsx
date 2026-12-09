import { useEffect, useRef, type CSSProperties } from 'react';
import { formatKRW } from '../domain/money';

const MAX_DIGITS = 12;

/** Amount field that opens the iOS number pad and shows the value as ₩12,500 while typing. */
export function AmountInput({
  value,
  onChange,
  autoFocus,
  style,
  label = 'Amount',
}: {
  value: number;
  onChange: (v: number) => void;
  autoFocus?: boolean;
  style?: CSSProperties;
  label?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const text = value > 0 ? formatKRW(value) : '';

  useEffect(() => {
    if (!autoFocus) return;
    // Wait for the sheet to slide in so iOS doesn't scroll the page to an off-screen field.
    const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), 320);
    return () => clearTimeout(t);
  }, [autoFocus]);

  // Formatting rewrites the text, so keep the caret at the end where digits are typed.
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement === el) el.setSelectionRange(el.value.length, el.value.length);
  }, [text]);

  return (
    <input
      ref={ref}
      className={`amount-display amount-input num${text.length > 14 ? ' long' : ''}`}
      style={style}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      enterKeyHint="done"
      aria-label={label}
      placeholder={formatKRW(0)}
      value={text}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
        onChange(digits ? Number(digits) : 0);
      }}
      onFocus={(e) => {
        const el = e.currentTarget;
        requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}
