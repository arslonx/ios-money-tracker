import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { keepKeyboard } from './keyboard';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Render body without the default padded scroll container. */
  bare?: boolean;
}

const spring = { type: 'spring', damping: 34, stiffness: 380, mass: 0.9 } as const;

export function Sheet({ open, onClose, title, left, right, children, className, bare }: Props) {
  const controls = useDragControls();

  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => (open && sheetRef.current ? keepKeyboard(sheetRef.current) : undefined), [open]);

  const wasOpen = useRef(open);
  useEffect(() => {
    // Drop the keyboard together with the sheet instead of after it.
    if (wasOpen.current && !open && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    wasOpen.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            className="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />
          <motion.div
            key="sheet"
            ref={sheetRef}
            className={`sheet ${className ?? ''}`}
            role="dialog"
            aria-modal="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={spring}
            drag="y"
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.9 }}
            onDragEnd={onDragEnd}
          >
            <div className="sheet-handle" onPointerDown={(e) => controls.start(e)} />
            {(title || left || right) && (
              <div className="sheet-header" onPointerDown={(e) => (e.target as HTMLElement).closest('button') || controls.start(e)}>
                <div style={{ justifySelf: 'start' }}>{left}</div>
                <div className="title">{title}</div>
                <div style={{ justifySelf: 'end' }}>{right}</div>
              </div>
            )}
            {bare ? children : <div className="sheet-body">{children}</div>}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
