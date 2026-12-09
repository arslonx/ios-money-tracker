import { useEffect } from 'react';

/** Keeps --kb set to the on-screen keyboard height so bottom sheets stay visible while typing. */
export function useKeyboardInset(): void {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      root.style.setProperty('--kb', `${Math.round(inset)}px`);
    };
    // iOS scrolls the (fixed) document to reveal inputs; put it back after.
    const onFocusOut = () => setTimeout(() => window.scrollTo(0, 0), 50);
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);
}
