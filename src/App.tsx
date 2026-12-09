import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { requestPersistence } from './db/db';
import { useUI } from './state/ui';
import { IconChart, IconGear, IconHome, IconList, IconVault, IconPlus } from './ui/icons';
import { NavContext, type NavApi } from './ui/nav';
import { useViewport } from './ui/keyboard';
import type { Route, TabId } from './screens/routes';
import { RouteView } from './screens/RouteView';

const TABS: Array<{ id: TabId; label: string; Icon: typeof IconHome }> = [
  { id: 'home', label: 'Home', Icon: IconHome },
  { id: 'transactions', label: 'Transactions', Icon: IconList },
  { id: 'stats', label: 'Stats', Icon: IconChart },
  { id: 'savings', label: 'Savings', Icon: IconVault },
  { id: 'settings', label: 'Settings', Icon: IconGear },
];

// Forms hide the + button so it doesn't cover their fields.
const FORM_ROUTES = new Set<Route['name']>(['account', 'category', 'goalEdit', 'payday', 'backup', 'kbdTest']);

const spring = { type: 'spring', damping: 36, stiffness: 340, mass: 1 } as const;
let routeKey = 0;
type Layer = { key: number; route: Route };

function Layer({ layer, index, top, nav }: { layer: Layer; index: number; top: number; nav: NavApi }) {
  const controls = useDragControls();
  const isTop = index === top;
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 110 || info.velocity.x > 500) nav.pop();
  };
  const value = useMemo(() => ({ ...nav, depth: index }), [nav, index]);
  return (
    <motion.div
      className={`stack-layer${isTop ? '' : ' below'}`}
      initial={index === 0 ? false : { x: '100%', boxShadow: '-10px 0 30px rgba(0,0,0,0.12)' }}
      animate={{ x: isTop ? 0 : '-28%' }}
      exit={{ x: '100%' }}
      transition={spring}
      drag={index > 0 && isTop ? 'x' : false}
      dragListener={false}
      dragControls={controls}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0, right: 1 }}
      onDragEnd={onDragEnd}
      aria-hidden={!isTop}
    >
      <NavContext.Provider value={value}>
        <RouteView route={layer.route} />
      </NavContext.Provider>
      {index > 0 && isTop && <div className="edge-swipe" onPointerDown={(e) => controls.start(e)} />}
    </motion.div>
  );
}

export default function App() {
  const ui = useUI();
  const [tab, setTab] = useState<TabId>('home');
  const [stacks, setStacks] = useState<Record<TabId, Layer[]>>(() =>
    Object.fromEntries(TABS.map((t) => [t.id, [{ key: routeKey++, route: { name: 'root', tab: t.id } }]])) as Record<TabId, Layer[]>,
  );
  useViewport();
  const [fabAway, setFabAway] = useState(false);

  // The + button steps aside while scrolling down so it never sits on content, and returns on scroll up.
  useEffect(() => {
    const last = new WeakMap<EventTarget, number>();
    const onScroll = (e: Event) => {
      const el = e.target as HTMLElement;
      if (!el.hasAttribute?.('data-scroller')) return;
      const y = el.scrollTop;
      const prev = last.get(el) ?? 0;
      last.set(el, y);
      const atEnd = y + el.clientHeight >= el.scrollHeight - 8;
      if (y < 40) setFabAway(false);
      else if (atEnd || y - prev > 4) setFabAway(true);
      else if (prev - y > 4) setFabAway(false);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, []);
  useEffect(() => setFabAway(false), [tab, stacks]);

  // Say so once after an update has been installed.
  useEffect(() => {
    const prev = localStorage.getItem('appVersion');
    if (prev && prev !== __APP_VERSION__) ui.toast(`Updated to version ${__APP_VERSION__}`);
    localStorage.setItem('appVersion', __APP_VERSION__);
  }, [ui]);

  useEffect(() => {
    void requestPersistence();
    const stopZoom = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', stopZoom);
    return () => document.removeEventListener('gesturestart', stopZoom);
  }, []);

  const push = useCallback((route: Route) => setStacks((s) => ({ ...s, [tab]: [...s[tab], { key: routeKey++, route }] })), [tab]);
  const pop = useCallback(() => setStacks((s) => (s[tab].length > 1 ? { ...s, [tab]: s[tab].slice(0, -1) } : s)), [tab]);
  const nav = useMemo<NavApi>(() => ({ push, pop, depth: 0, switchTab: setTab }), [push, pop]);

  const selectTab = (id: TabId) => {
    if (id === tab) {
      // iOS: tapping the active tab pops to root, then scrolls to top.
      if (stacks[id].length > 1) setStacks((s) => ({ ...s, [id]: s[id].slice(0, 1) }));
      else document.querySelector<HTMLElement>(`[data-tab="${id}"] [data-scroller]`)?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setTab(id);
  };

  return (
    <div className="app">
      {TABS.map((t) => (
        <div key={t.id} className="tab-pane" data-tab={t.id} hidden={t.id !== tab}>
          <AnimatePresence initial={false}>
            {stacks[t.id].map((layer, i) => (
              <Layer key={layer.key} layer={layer} index={i} top={stacks[t.id].length - 1} nav={nav} />
            ))}
          </AnimatePresence>
        </div>
      ))}
      <button className={`fab${FORM_ROUTES.has(stacks[tab].at(-1)!.route.name) || fabAway ? ' hidden' : ''}`} aria-label="Add transaction" onClick={() => ui.openEntry()}>
        <IconPlus />
      </button>
      <nav className="tabbar">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} className={`tab${id === tab ? ' active' : ''}`} onClick={() => selectTab(id)} aria-current={id === tab}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
