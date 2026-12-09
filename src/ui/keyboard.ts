import { useEffect } from 'react';

/**
 * iOS Home Screen apps (black-translucent status bar) can report a layout viewport that is
 * one status-bar height shorter than the screen, leaving a blank strip under the tab bar.
 * The app is always full screen on iPhone, so trust screen.height there.
 */
function appHeight(): number {
  const h = Math.min(window.innerHeight, document.documentElement.clientHeight || window.innerHeight);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  const portrait = window.innerHeight > window.innerWidth;
  const gap = screen.height - h;
  if (standalone && portrait && screen.width <= 500 && gap > 0 && gap <= 100) return screen.height;
  return h;
}

/** Sets --app-h (real app height) and --kb (on-screen keyboard height measured from the app's bottom). */
export function useViewport(): void {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    let appH = 0;
    const update = () => {
      appH = appHeight();
      root.style.setProperty('--app-h', `${appH}px`);
      if (!vv) return;
      const kb = Math.max(0, Math.round(appH - vv.height - vv.offsetTop));
      // Small differences are browser chrome, not a keyboard.
      const open = kb > 120;
      root.style.setProperty('--kb', `${open ? kb : 0}px`);
      root.classList.toggle('kb-open', open);
    };
    // iOS scrolls the (fixed) document to reveal inputs; put it back after.
    const onFocusOut = () => setTimeout(() => window.scrollTo(0, 0), 50);
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);
}

/**
 * iOS only raises the keyboard for focus() inside a tap handler. Focus a hidden numeric input
 * synchronously during the tap; the sheet's amount field takes focus over once it has mounted.
 */
export function primeKeyboard(): void {
  let el = document.getElementById('kb-primer') as HTMLInputElement | null;
  if (!el) {
    el = document.createElement('input');
    el.id = 'kb-primer';
    el.type = 'text';
    el.inputMode = 'numeric';
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;pointer-events:none;';
    document.body.appendChild(el);
  }
  el.focus({ preventScroll: true });
}
