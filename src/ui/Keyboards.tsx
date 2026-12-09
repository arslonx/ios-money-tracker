import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { KeypadKey } from '../domain/money';
import { IconBackspace } from './icons';
import { useBufferValue, type TextBuffer } from './textBuffer';

/**
 * In-app keyboards drawn to look like the iPhone's. The system keyboard never opens in the
 * entry sheet, so iOS can't add its form bar or shift the page.
 *
 * Speed matters here, so typing skips React: one pointer listener on the whole keyboard sends
 * each touch to the nearest key (no dead gaps between keys, like iOS) on touch-down, and fields
 * update their text node directly. React only re-renders when the layer or shift state changes.
 */

/** Timing of one key press, for the keyboard test screen. */
export interface KeyProbe {
  /** Touch → handler start: how long iOS took to deliver the event. */
  delivery: number;
  /** Time spent handling the key. */
  handler: number;
  /** The touch landed between keys and was sent to the nearest one. */
  gap: boolean;
  /** performance.now() when handling ended. */
  end: number;
  key: string;
}

interface CachedKey {
  el: HTMLElement;
  key: string;
  bubble: string | undefined;
  repeat: boolean;
  l: number;
  t: number;
  r: number;
  b: number;
}

function measureKeys(root: HTMLElement): CachedKey[] {
  const o = root.getBoundingClientRect();
  return [...root.querySelectorAll<HTMLElement>('[data-key]')].map((el) => {
    const r = el.getBoundingClientRect();
    return { el, key: el.dataset.key!, bubble: el.dataset.bubble, repeat: 'repeat' in el.dataset, l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top };
  });
}

/**
 * A tap on a key is followed by a click at the same spot. If the key closed the keyboard (✓),
 * that click would land on whatever is underneath, such as the tab bar. Swallow clicks inside
 * the area where a key was just pressed.
 */
let clickGuard: { until: number; rect: DOMRect } | null = null;
let clickGuardInstalled = false;
function guardClicks(rect: DOMRect) {
  clickGuard = { until: performance.now() + 800, rect };
  if (clickGuardInstalled) return;
  clickGuardInstalled = true;
  document.addEventListener(
    'click',
    (e) => {
      const g = clickGuard;
      if (!g || performance.now() > g.until) return;
      if (e.clientX >= g.rect.left && e.clientX <= g.rect.right && e.clientY >= g.rect.top && e.clientY <= g.rect.bottom) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}

function useKeySurface(ref: RefObject<HTMLDivElement | null>, onKey: (key: string) => void, probe?: (p: KeyProbe) => void): void {
  const keys = useRef<CachedKey[]>([]);
  const handler = useRef(onKey);
  handler.current = onKey;
  const probeRef = useRef(probe);
  probeRef.current = probe;

  // Key positions relative to the keyboard; refreshed after every render and on resize.
  useLayoutEffect(() => {
    if (ref.current) keys.current = measureKeys(ref.current);
  });

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const bubble = root.querySelector<HTMLElement>('.kbubble');
    type Down = { k: CachedKey; timer?: ReturnType<typeof setTimeout> };
    const down = new Map<number, Down>();
    let bubbleOwner = -1;

    const nearest = (x: number, y: number): [CachedKey | undefined, boolean] => {
      let best: CachedKey | undefined;
      let bestD = Infinity;
      for (const k of keys.current) {
        const dx = x < k.l ? k.l - x : x > k.r ? x - k.r : 0;
        const dy = y < k.t ? k.t - y : y > k.b ? y - k.b : 0;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = k;
          if (d === 0) break;
        }
      }
      return [best, bestD > 0];
    };

    const release = (id: number) => {
      const d = down.get(id);
      if (!d) return;
      clearTimeout(d.timer);
      down.delete(id);
      if (![...down.values()].some((o) => o.k.el === d.k.el)) d.k.el.classList.remove('pressed');
      if (bubble && bubbleOwner === id) {
        bubble.style.display = 'none';
        bubbleOwner = -1;
      }
    };

    const onDown = (e: PointerEvent) => {
      const start = performance.now();
      e.preventDefault();
      const o = root.getBoundingClientRect();
      guardClicks(o);
      const [k, gap] = nearest(e.clientX - o.left, e.clientY - o.top);
      if (!k) return;
      release(e.pointerId);
      k.el.classList.add('pressed');
      const entry: Down = { k };
      down.set(e.pointerId, entry);
      if (bubble && k.bubble) {
        const w = k.r - k.l;
        bubble.textContent = k.bubble;
        bubble.style.width = `${w * 1.45}px`;
        bubble.style.transform = `translate(${k.l - w * 0.225}px, ${k.t - 56}px)`;
        bubble.style.display = 'grid';
        bubbleOwner = e.pointerId;
      }
      handler.current(k.key);
      const end = performance.now();
      probeRef.current?.({ delivery: start - e.timeStamp, handler: end - start, gap, end, key: k.key });
      if (k.repeat) {
        const loop = (delay: number) => {
          entry.timer = setTimeout(() => {
            handler.current(k.key);
            loop(80);
          }, delay);
        };
        loop(420);
      }
    };
    const onUp = (e: PointerEvent) => release(e.pointerId);
    // Cancelling the touch stops iOS from also sending a click to whatever ends up under the
    // finger (e.g. the tab bar once ✓ hides the keyboard), and from starting text selection.
    const onTouch = (e: TouchEvent) => e.cancelable && e.preventDefault();

    root.addEventListener('touchstart', onTouch, { passive: false });
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', onUp);
    const ro = new ResizeObserver(() => {
      keys.current = measureKeys(root);
    });
    ro.observe(root);
    return () => {
      down.forEach((d) => clearTimeout(d.timer));
      root.removeEventListener('touchstart', onTouch);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      ro.disconnect();
    };
  }, [ref]);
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
  const ref = useRef<HTMLDivElement>(null);
  useKeySurface(ref, (k) => onKey(k as KeypadKey | 'back'));
  return (
    <div ref={ref} className="kbd kbd-num">
      {NUM_KEYS.map(([k, letters]) => (
        <div key={k} className="kkey nk" data-key={k} role="button" aria-label={k}>
          <span className="d">{k}</span>
          <span className="l">{letters}</span>
        </div>
      ))}
      <div className="kkey nk" data-key="000" role="button" aria-label="000">
        <span className="d small">000</span>
      </div>
      <div className="kkey nk" data-key="0" role="button" aria-label="0">
        <span className="d">0</span>
      </div>
      <div className="kkey nk fn" data-key="back" data-repeat="" role="button" aria-label="Delete">
        <IconBackspace />
      </div>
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
  buffer,
  onDone,
  maxLength = 200,
  probe,
}: {
  buffer: TextBuffer;
  onDone: () => void;
  maxLength?: number;
  probe?: (p: KeyProbe) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [layer, setLayer] = useState<Layer>('abc');
  const [manual, setManual] = useState<Shift | null>(null);
  // Like iOS: capital letter at the start and after a sentence ends. Subscribes to a boolean only,
  // so the keyboard re-renders when that flips, not on every keystroke.
  const autoCap = useBufferValue(buffer, shouldCapitalize);
  const shift: Shift = manual ?? (autoCap ? 'on' : 'off');

  // The key handler reads live values from here, so it never waits for a re-render.
  const st = useRef({ layer, manual, lastSpace: 0, lastShift: 0 });
  st.current.layer = layer;
  st.current.manual = manual;
  const done = useRef(onDone);
  done.current = onDone;

  const setManualNow = (m: Shift | null) => {
    st.current.manual = m;
    setManual(m);
  };
  const setLayerNow = (l: Layer) => {
    st.current.layer = l;
    setLayer(l);
  };

  useKeySurface(
    ref,
    (key) => {
      const s = st.current;
      const shiftNow: Shift = s.manual ?? (shouldCapitalize(buffer.get()) ? 'on' : 'off');
      switch (key) {
        case 'shift': {
          const now = Date.now();
          setManualNow(now - s.lastShift < 350 ? 'lock' : shiftNow === 'off' ? 'on' : 'off');
          s.lastShift = now;
          return;
        }
        case 'back':
          buffer.set((v) => Array.from(v).slice(0, -1).join(''));
          return;
        case 'mode':
          setLayerNow(s.layer === 'abc' ? '123' : 'abc');
          return;
        case 'sym':
          setLayerNow(s.layer === '123' ? 'sym' : '123');
          return;
        case 'done':
          done.current();
          return;
        case 'space': {
          const now = Date.now();
          // Double space types ". " like iOS.
          buffer.set((v) => (now - s.lastSpace < 450 && /[^\s.!?] $/.test(v) ? `${v.slice(0, -1)}. ` : v.length >= maxLength ? v : `${v} `));
          s.lastSpace = now;
          if (shiftNow !== 'lock' && s.manual !== null) setManualNow(null);
          if (s.layer !== 'abc') setLayerNow('abc');
          return;
        }
        default: {
          const ch = s.layer === 'abc' && shiftNow !== 'off' ? key.toUpperCase() : key;
          buffer.set((v) => (v.length >= maxLength ? v : v + ch));
          if (shiftNow !== 'lock' && s.manual !== null) setManualNow(null);
        }
      }
    },
    probe,
  );

  const rows = ROWS[layer];
  const upper = layer === 'abc' && shift !== 'off';
  const char = (c: string) => {
    const out = upper ? c.toUpperCase() : c;
    return (
      <div key={c} className="kkey tk" data-key={c} data-bubble={out} role="button" aria-label={out}>
        {out}
      </div>
    );
  };

  return (
    <div ref={ref} className="kbd kbd-text">
      <div className="krow">{[...rows[0]].map(char)}</div>
      <div className={`krow${layer === 'abc' ? ' inset' : ''}`}>{[...rows[1]].map(char)}</div>
      <div className="krow">
        {layer === 'abc' ? (
          <div className={`kkey tk fn wide shift${shift !== 'off' ? ' on' : ''}`} data-key="shift" role="button" aria-label="Shift">
            <svg viewBox="0 0 24 24" width="22" height="22" fill={shift !== 'off' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path d="M12 3.5 3.5 12.5H8v6.5h8v-6.5h4.5L12 3.5Z" />
              {shift === 'lock' && <path d="M8 21.5h8" />}
            </svg>
          </div>
        ) : (
          <div className="kkey tk fn wide small-label" data-key="sym" role="button" aria-label={layer === '123' ? '#+=' : '123'}>
            {layer === '123' ? '#+=' : '123'}
          </div>
        )}
        <div className="kgap" />
        {[...rows[2]].map(char)}
        <div className="kgap" />
        <div className="kkey tk fn wide" data-key="back" data-repeat="" role="button" aria-label="Delete">
          <IconBackspace />
        </div>
      </div>
      <div className="krow bottom">
        <div className="kkey tk fn mode small-label" data-key="mode" role="button" aria-label={layer === 'abc' ? '123' : 'ABC'}>
          {layer === 'abc' ? '123' : 'ABC'}
        </div>
        <div className="kkey tk space" data-key="space" role="button" aria-label="Space">
          space
        </div>
        <div className="kkey tk done" data-key="done" role="button" aria-label="Done">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        </div>
      </div>
      <div className="kbubble" aria-hidden="true" />
    </div>
  );
}

/**
 * Looks like a text field; typing happens on TextKeyboard. The text node is updated directly
 * from the buffer, so a keystroke doesn't re-render anything.
 */
export function FakeField({
  buffer,
  placeholder,
  active,
  onActivate,
  icon,
}: {
  buffer: TextBuffer;
  placeholder: string;
  active: boolean;
  onActivate: () => void;
  icon?: ReactNode;
}) {
  const rootRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const apply = () => {
      const v = buffer.get();
      if (textRef.current) textRef.current.textContent = v;
      rootRef.current?.classList.toggle('empty', !v);
    };
    apply();
    return buffer.subscribe(apply);
  }, [buffer]);
  return (
    <button ref={rootRef} type="button" className={`note-input fake-field${active ? ' active' : ''}`} onClick={onActivate}>
      {icon}
      <span className="ff-text">
        <span className="ff-inner">
          <span ref={textRef} />
          {active && <span className="caret" />}
          <span className="ph">{placeholder}</span>
        </span>
      </span>
    </button>
  );
}
