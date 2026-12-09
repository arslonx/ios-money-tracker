import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Section } from '../ui/bits';
import { FakeField, TextKeyboard, type KeyProbe } from '../ui/Keyboards';
import { Page } from '../ui/Page';
import { useBuffer } from '../ui/textBuffer';

const TARGET = 'the quick brown fox jumps over the lazy dog';

interface Sample extends KeyProbe {
  /** Touch → start of the next frame, i.e. roughly when the letter is drawn. */
  frame: number;
}

interface Result {
  keys: number;
  gaps: number;
  errors: number;
  cpm: number;
  delivery: [number, number];
  handler: [number, number];
  frame: [number, number];
}

function stats(v: number[]): [number, number] {
  if (!v.length) return [0, 0];
  const s = [...v].sort((a, b) => a - b);
  return [s[s.length >> 1]!, s[Math.min(s.length - 1, Math.floor(s.length * 0.9))]!];
}

function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

const ms = ([med, p90]: [number, number]) => `${med.toFixed(1)} ms · 90% under ${p90.toFixed(1)} ms`;

/** Types a sentence on the in-app keyboard and reports how fast it responds on this phone. */
export function KeyboardTest() {
  const buffer = useBuffer('');
  const samples = useRef<Sample[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [run, setRun] = useState(0);

  const probe = (p: KeyProbe) => {
    const touch = p.end - p.handler - p.delivery;
    const s: Sample = { ...p, frame: 0 };
    samples.current.push(s);
    requestAnimationFrame((t) => {
      s.frame = Math.max(0, t - touch);
    });
  };

  const finish = () => {
    const all = samples.current.filter((s) => s.key !== 'done');
    if (!all.length) return;
    const text = buffer.get().trim().toLowerCase();
    const secs = (all.at(-1)!.end - all[0]!.end) / 1000;
    setResult({
      keys: all.length,
      gaps: all.filter((s) => s.gap).length,
      errors: editDistance(text, TARGET),
      cpm: secs > 0 ? Math.round((text.length / secs) * 60) : 0,
      delivery: stats(all.map((s) => s.delivery)),
      handler: stats(all.map((s) => s.handler)),
      frame: stats(all.map((s) => s.frame)),
    });
  };

  const reset = () => {
    samples.current = [];
    buffer.set('');
    setResult(null);
    setRun((r) => r + 1);
  };

  return (
    <Page title="Keyboard test" noTabbar right={<button className="nav-btn" onClick={reset}>Reset</button>}>
      <Section footer="Type the sentence as fast as you normally would, then tap ✓ to see the numbers.">
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="footnote muted">Type this:</div>
          <div className="headline" style={{ marginTop: 4 }}>{TARGET}</div>
        </div>
        <div style={{ margin: '0 -16px' }}>
          <FakeField key={run} buffer={buffer} placeholder="Start typing…" active onActivate={() => {}} />
        </div>
      </Section>

      {result && (
        <Section header="Results" footer="Tap Reset to try again.">
          <div className="group">
            {[
              ['Speed', `${result.cpm} characters/min`],
              ['Mistakes', `${result.errors}`],
              ['Keys pressed', `${result.keys}`],
              ['Taps between keys (caught)', `${result.gaps}`],
              ['Touch → letter on screen', ms(result.frame)],
              ['iOS delivering the touch', ms(result.delivery)],
              ['App handling the key', ms(result.handler)],
            ].map(([k, v]) => (
              <div key={k} className="cell">
                <span className="main subhead">{k}</span>
                <span className="value subhead num" style={{ color: 'var(--label)' }}>{v}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      <div style={{ height: 300 }} />

      {/* Above the tab bar, which would otherwise cover the bottom row. */}
      {!result &&
        createPortal(
          <div className="keypad-area kbd-dock">
            <TextKeyboard key={run} buffer={buffer} onDone={finish} probe={probe} />
          </div>,
          document.body,
        )}
    </Page>
  );
}
