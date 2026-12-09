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

const isTextField = (el: Element | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !['date', 'file', 'checkbox', 'radio'].includes(el.type));

/**
 * Sets --app-h (real app height). While the keyboard is up, the whole app is pinned to the
 * visible area above it (--vv-top/--vv-h), so whatever iOS scrolls to reveal a field, the
 * layout lines up with the keyboard instead of being pushed off screen.
 */
export function useViewport(): void {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const update = () => {
      const appH = appHeight();
      root.style.setProperty('--app-h', `${appH}px`);
      const open = Boolean(vv && vv.height < appH - 150 && isTextField(document.activeElement));
      root.classList.toggle('kb-open', open);
      if (open && vv) {
        root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
        root.style.setProperty('--vv-h', `${Math.round(vv.height)}px`);
      } else {
        root.style.removeProperty('--vv-top');
        root.style.removeProperty('--vv-h');
      }
    };
    // Undo the page scroll iOS adds to reveal a field, once no field is focused any more.
    const onFocusOut = () =>
      setTimeout(() => {
        if (isTextField(document.activeElement)) return;
        window.scrollTo(0, 0);
        update();
      }, 60);
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('focusin', update);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('focusin', update);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);
}

/**
 * Keeps the keyboard up when a button inside `container` is tapped (segments, chips, pills):
 * buttons don't take focus, and if iOS blurs the field anyway, it's focused again in the tap.
 */
export function keepKeyboard(container: HTMLElement): () => void {
  let last: HTMLElement | null = null;
  let blurredAt = 0;
  const onFocusIn = (e: FocusEvent) => {
    if (isTextField(e.target as Element)) last = e.target as HTMLElement;
  };
  const onFocusOut = (e: FocusEvent) => {
    if (e.target === last) blurredAt = Date.now();
  };
  const onMouseDown = (e: MouseEvent) => {
    const t = e.target as Element;
    if (t.closest('button') && !t.closest('input, select, textarea, label')) e.preventDefault();
  };
  const onClick = (e: MouseEvent) => {
    const t = e.target as Element;
    if (!t.closest('button') || !last || !last.isConnected) return;
    if (document.activeElement === last || Date.now() - blurredAt > 600) return;
    last.focus({ preventScroll: true });
  };
  container.addEventListener('focusin', onFocusIn);
  container.addEventListener('focusout', onFocusOut);
  container.addEventListener('mousedown', onMouseDown);
  container.addEventListener('click', onClick);
  return () => {
    container.removeEventListener('focusin', onFocusIn);
    container.removeEventListener('focusout', onFocusOut);
    container.removeEventListener('mousedown', onMouseDown);
    container.removeEventListener('click', onClick);
  };
}
