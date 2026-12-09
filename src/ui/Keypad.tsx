import { appendKey, backspace, type KeypadKey } from '../domain/money';
import { IconBackspace } from './icons';

const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0'];

export function Keypad({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="keypad">
      {KEYS.map((k) => (
        <button key={k} className={`key${k === '000' ? ' small-text' : ''}`} onClick={() => onChange(appendKey(value, k))}>
          {k}
        </button>
      ))}
      <button
        className="key fn"
        aria-label="Delete"
        onClick={() => onChange(backspace(value))}
        onContextMenu={(e) => {
          e.preventDefault();
          onChange(0);
        }}
      >
        <IconBackspace />
      </button>
    </div>
  );
}
