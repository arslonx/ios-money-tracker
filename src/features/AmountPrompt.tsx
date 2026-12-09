import { useEffect, useState } from 'react';
import { appendKey, backspace, formatKRW } from '../domain/money';
import { NumPad } from '../ui/Keyboards';
import { haptic } from '../ui/haptics';
import { Sheet } from '../ui/Sheet';

export interface AmountPromptOptions {
  title: string;
  initial?: number;
  /** Shows a "Remove" button that resolves with null. */
  clearLabel?: string;
  hint?: string;
  allowZero?: boolean;
}

export function AmountPrompt({ request, onDone }: { request: AmountPromptOptions | null; onDone: (v: number | null | undefined) => void }) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (request) setValue(request.initial ?? 0);
  }, [request]);

  const canSave = value > 0 || Boolean(request?.allowZero);
  return (
    <Sheet
      open={Boolean(request)}
      onClose={() => onDone(undefined)}
      title={request?.title}
      className="entry"
      bare
      left={
        <button className="nav-btn" onClick={() => onDone(undefined)}>
          Cancel
        </button>
      }
      right={
        request?.clearLabel ? (
          <button className="nav-btn" style={{ color: 'var(--red)' }} onClick={() => onDone(null)}>
            {request.clearLabel}
          </button>
        ) : undefined
      }
    >
      <div className={`amount-display num${value === 0 ? ' placeholder' : ''}`}>
        {formatKRW(value)}
        <span className="caret" />
      </div>
      {request?.hint && <p className="footnote muted" style={{ textAlign: 'center', padding: '0 24px 8px' }}>{request.hint}</p>}
      <div className="keypad-area" style={{ marginTop: 8 }}>
        <NumPad onKey={(k) => setValue((v) => (k === 'back' ? backspace(v) : appendKey(v, k)))} />
        <div className="save-row">
          <button
            className="btn"
            disabled={!canSave}
            onClick={() => {
              haptic();
              onDone(value);
            }}
          >
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
