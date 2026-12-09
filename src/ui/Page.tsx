import { useEffect, useRef, type ReactNode } from 'react';
import { IconBack } from './icons';
import { useNav } from './nav';

interface Props {
  title: string;
  /** Large collapsing title (root screens). Pushed screens show a small centered title. */
  large?: boolean;
  subtitle?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  noTabbar?: boolean;
  backLabel?: string;
}

export function Page({ title, large, subtitle, left, right, children, noTabbar, backLabel }: Props) {
  const pageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nav = useNav();
  const canGoBack = nav.depth > 0;

  useEffect(() => {
    const scroller = scrollRef.current;
    const page = pageRef.current;
    if (!scroller || !page) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = scroller.scrollTop;
      // Large title fades into the bar over its own height; small-title pages just get the bar background.
      const collapse = large ? Math.min(1, Math.max(0, (y - 20) / 24)) : Math.min(1, Math.max(0, y / 12));
      page.style.setProperty('--collapse', collapse.toFixed(3));
      const title = page.querySelector<HTMLElement>('.large-title');
      if (title) title.style.transform = y < 0 ? `scale(${Math.min(1.1, 1 - y / 600)})` : '';
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [large]);

  return (
    <div ref={pageRef} className={`page${large ? '' : ' small-title'}${noTabbar ? ' no-tabbar' : ''}`}>
      <header className="navbar">
        <div className="nav-left">
          {canGoBack && (
            <button className="nav-btn" onClick={nav.pop} aria-label="Back">
              <IconBack style={{ width: 12, height: 20 }} />
              <span style={{ marginLeft: 4 }}>{backLabel ?? 'Back'}</span>
            </button>
          )}
          {left}
        </div>
        <div className="nav-title ellipsis">{title}</div>
        <div className="nav-right">{right}</div>
      </header>
      <div ref={scrollRef} className="scroller" data-scroller>
        {large && <h1 className="large-title">{title}</h1>}
        {subtitle && <div className="page-subtitle">{subtitle}</div>}
        {!large && <div style={{ height: 12 }} />}
        {children}
      </div>
    </div>
  );
}
