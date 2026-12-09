import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { KeypadKey } from '../domain/money';
import { IconBackspace } from './icons';

/**
 * In-app keyboards drawn to look like the iPhone's. The system keyboard never opens in the
 * entry sheet, so iOS can't add its form bar or shift the page.
 */

interface KeyProps {
  className?: string;
  label?: string;
  /** Fires on touch-down and repeats while held (backspace). Otherwise fires on release. */
  repeat?: boolean;
  onPress: () => void;
  children: ReactNode;
  ariaLabel?: string;
}

function Key({ className, label, repeat, onPress, children, ariaLabel }: KeyProps) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const press = useRef(onPress);
  press.current = onPress;
  const stop = (el: HTMLElement) => {
    el.classList.remove('pressed');
    clearTimeout(timer.current);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={`kkey ${className ?? ''}`}
      data-label={label}
      aria-label={ariaLabel ?? label}
      onPointerDown={(e: RPointerEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        e.currentTarget.classList.add('pressed');
        if (repeat) {
          press.current();
          const loop = (delay: number) => {
            timer.current = setTimeout(() => {
              press.current();
              loop(80);
            }, delay);
          };
          loop(420);
        }
      }}
      onPointerUp={(e) => {
        const wasPressed = e.currentTarget.classList.contains('pressed');
        stop(e.currentTarget);
        if (!repeat && wasPressed) press.current();
      }}
      onPointerCancel={(e) => stop(e.currentTarget)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

const NUM_KEYS: Array<[KeypadKey, string]> = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
];

export function NumPad({ onKey }: { onKey: (k: KeypadKey | 'back') => void }) {
  return (
    <div className="kbd kbd-num">
      {NUM_KEYS.map(([k, letters]) => (
        <Key key={k} className="nk" label={k} onPress={() => onKey(k)}>
          <span className="d">{k}</span>
          <span className="l">{letters}</span>
        </Key>
      ))}
      <Key className="nk" label="000" onPress={() => onKey('000')}>
        <span className="d small">000</span>
      </Key>
      <Key className="nk" label="0" onPress={() => onKey('0')}>
        <span className="d">0</span>
      </Key>
      <Key className="nk fn" ariaLabel="Delete" repeat onPress={() => onKey('back')}>
        <IconBackspace />
      </Key>
    </div>
  );
}

type Layer = 'abc' | '123' | 'sym';
type Shift = 'off' | 'on' | 'lock';

const ROWS: Record<Layer, [string, string, string]> = {
  abc: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  '123': ['1234567890', '-/:;()₩&@"', ".,?!'"],
  sym: ['[]{}#%^*+=', '_\\|~<>€$£•', ".,?!'"],
};

const shouldCapitalize = (v: string) => v.length === 0 || /[.!?]\s+$/.test(v);

export function TextKeyboard({
  value,
  onChange,
  onDone,
  maxLength = 200,
}: {
  value: string;
  onChange: (update: (v: string) => string) => void;
  onDone: () => void;
  maxLength?: number;
}) {
  const [layer, setLayer] = useState<Layer>('abc');
  const [shift, setShift] = useState<Shift>(() => (shouldCapitalize(value) ? 'on' : 'off'));
  const lastSpace = useRef(0);
  const lastShift = useRef(0);

  // Like iOS: capital letter at the start and after a sentence ends.
  useEffect(() => {
    setShift((s) => (s === 'lock' ? s : shouldCapitalize(value) ? 'on' : 'off'));
  }, [value]);

  const insert = (s: string) => onChange((v) => (v.length >= maxLength ? v : v + s));
  const rows = ROWS[layer];
  const upper = layer === 'abc' && shift !== 'off';

  const char = (c: string) => {
    const out = upper ? c.toUpperCase() : c;
    return (
      <Key key={c} className="tk" label={out} onPress={() => insert(out)}>
        {out}
      </Key>
    );
  };

  return (
    <div className="kbd kbd-text">
      <div className="krow">{[...rows[0]].map(char)}</div>
      <div className={`krow${layer === 'abc' ? ' inset' : ''}`}>{[...rows[1]].map(char)}</div>
      <div className="krow">
        {layer === 'abc' ? (
          <Key
            className={`tk fn wide shift${shift !== 'off' ? ' on' : ''}${shift === 'lock' ? ' lock' : ''}`}
            ariaLabel="Shift"
            onPress={() => {
              const now = Date.now();
              setShift((s) => (now - lastShift.current < 350 ? 'lock' : s === 'off' ? 'on' : 'off'));
              lastShift.current = now;
            }}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill={shift !== 'off' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path d="M12 3.5 3.5 12.5H8v6.5h8v-6.5h4.5L12 3.5Z" />
              {shift === 'lock' && <path d="M8 21.5h8" />}
            </svg>
          </Key>
        ) : (
          <Key className="tk fn wide small-label" ariaLabel={layer === '123' ? '#+=' : '123'} onPress={() => setLayer(layer === '123' ? 'sym' : '123')}>
            {layer === '123' ? '#+=' : '123'}
          </Key>
        )}
        <div className="kgap" />
        {[...rows[2]].map(char)}
        <div className="kgap" />
        <Key className="tk fn wide" ariaLabel="Delete" repeat onPress={() => onChange((v) => Array.from(v).slice(0, -1).join(''))}>
          <IconBackspace />
        </Key>
      </div>
      <div className="krow bottom">
        <Key className="tk fn mode small-label" ariaLabel={layer === 'abc' ? '123' : 'ABC'} onPress={() => setLayer(layer === 'abc' ? '123' : 'abc')}>
          {layer === 'abc' ? '123' : 'ABC'}
        </Key>
        <Key
          className="tk space"
          ariaLabel="Space"
          onPress={() => {
            const now = Date.now();
            // Double space types ". " like iOS.
            onChange((v) => (now - lastSpace.current < 450 && /[^\s.!?] $/.test(v) ? `${v.slice(0, -1)}. ` : v.length >= maxLength ? v : `${v} `));
            lastSpace.current = now;
            if (layer !== 'abc') setLayer('abc');
          }}
        >
          space
        </Key>
        <Key className="tk done" ariaLabel="Done" onPress={onDone}>
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </Key>
      </div>
    </div>
  );
}

/** Looks like a text field; typing happens on TextKeyboard. */
export function FakeField({
  value,
  placeholder,
  active,
  onActivate,
  icon,
}: {
  value: string;
  placeholder: string;
  active: boolean;
  onActivate: () => void;
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [value]);
  return (
    <button type="button" className={`note-input fake-field${active ? ' active' : ''}`} onClick={onActivate}>
      {icon}
      <span ref={ref} className="ff-text">
        {value}
        {active && <span className="caret" />}
        {!value && <span className="ph">{placeholder}</span>}
      </span>
    </button>
  );
}
