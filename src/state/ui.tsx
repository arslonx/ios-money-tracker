import { AnimatePresence, motion } from 'framer-motion';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import type { DebtAction, DebtDirection, ID, ISODate, TxType } from '../domain/types';
import { EntrySheet } from '../features/EntrySheet';
import { AmountPrompt, type AmountPromptOptions } from '../features/AmountPrompt';

export interface EntryPreset {
  editId?: ID;
  type?: TxType;
  date?: ISODate;
  amount?: number;
  accountId?: ID;
  toAccountId?: ID;
  categoryId?: ID;
  goalId?: ID;
  /** Start in Expense mode with the Savings chip selected. */
  savings?: boolean;
  debtId?: ID;
  debtAction?: DebtAction;
  direction?: DebtDirection;
  person?: string;
}

export interface ActionOption {
  label: string;
  value: string;
  destructive?: boolean;
  disabled?: boolean;
}

interface ActionSheetRequest {
  title?: string;
  message?: string;
  options: ActionOption[];
  resolve: (v: string | null) => void;
}

interface UIApi {
  openEntry: (preset?: EntryPreset) => void;
  actionSheet: (req: Omit<ActionSheetRequest, 'resolve'>) => Promise<string | null>;
  confirm: (opts: { title?: string; message?: string; confirm: string; destructive?: boolean }) => Promise<boolean>;
  toast: (message: string, action?: { label: string; run: () => void }) => void;
  promptAmount: (opts: AmountPromptOptions) => Promise<number | null | undefined>;
}

const UIContext = createContext<UIApi | null>(null);
export const useUI = () => {
  const ui = useContext(UIContext);
  if (!ui) throw new Error('useUI outside UIProvider');
  return ui;
};

function focusAmount() {
  document.querySelector<HTMLInputElement>('.sheet .amount-input')?.focus({ preventScroll: true });
}

export function UIProvider({ children }: { children: ReactNode }) {
  const [entry, setEntry] = useState<{ open: boolean; preset: EntryPreset; key: number }>({ open: false, preset: {}, key: 0 });
  const [sheet, setSheet] = useState<ActionSheetRequest | null>(null);
  const [toastState, setToast] = useState<{ id: number; message: string; action?: { label: string; run: () => void } } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [amountReq, setAmountReq] = useState<(AmountPromptOptions & { resolve: (v: number | null | undefined) => void }) | null>(null);

  const api = useMemo<UIApi>(
    () => ({
      openEntry: (preset = {}) => {
        flushSync(() => setEntry((e) => ({ open: true, preset, key: e.key + 1 })));
        // New entries start on the number pad. iOS only raises the keyboard for focus() inside the tap.
        if (!preset.editId && !preset.amount) focusAmount();
      },
      actionSheet: (req) => new Promise((resolve) => setSheet({ ...req, resolve })),
      confirm: async ({ title, message, confirm, destructive }) =>
        (await new Promise<string | null>((resolve) =>
          setSheet({ title, message, options: [{ label: confirm, value: 'ok', destructive }], resolve }),
        )) === 'ok',
      toast: (message, action) => {
        clearTimeout(toastTimer.current);
        setToast({ id: Date.now(), message, action });
        toastTimer.current = setTimeout(() => setToast(null), action ? 4500 : 2200);
      },
      promptAmount: (opts) => {
        return new Promise((resolve) => {
          flushSync(() => setAmountReq({ ...opts, resolve }));
          focusAmount();
        });
      },
    }),
    [],
  );

  const closeSheet = useCallback(
    (v: string | null) => {
      sheet?.resolve(v);
      setSheet(null);
    },
    [sheet],
  );

  return (
    <UIContext.Provider value={api}>
      {children}
      <EntrySheet key={entry.key} open={entry.open} preset={entry.preset} onClose={() => setEntry((e) => ({ ...e, open: false }))} />
      <AmountPrompt
        request={amountReq}
        onDone={(v) => {
          amountReq?.resolve(v);
          setAmountReq(null);
        }}
      />
      {createPortal(
        <AnimatePresence>
          {sheet && (
            <>
              <motion.div key="as-bg" className="backdrop" style={{ zIndex: 200 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => closeSheet(null)} />
              <motion.div
                key="as"
                className="action-sheet"
                initial={{ y: '110%' }}
                animate={{ y: 0 }}
                exit={{ y: '110%' }}
                transition={{ type: 'spring', damping: 32, stiffness: 400 }}
              >
                <div className="action-group">
                  {(sheet.title || sheet.message) && (
                    <div className="action-head">
                      {sheet.title && <strong>{sheet.title}</strong>}
                      {sheet.message}
                    </div>
                  )}
                  {sheet.options.map((o) => (
                    <button key={o.value} className={`action-btn${o.destructive ? ' destructive' : ''}`} disabled={o.disabled} onClick={() => closeSheet(o.value)}>
                      {o.label}
                    </button>
                  ))}
                </div>
                <div className="action-group">
                  <button className="action-btn cancel" onClick={() => closeSheet(null)}>
                    {sheet.options.length ? 'Cancel' : 'OK'}
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
      {createPortal(
        <AnimatePresence>
          {toastState && (
            <motion.div
              key={toastState.id}
              className="toast"
              initial={{ opacity: 0, y: -20, x: '-50%', scale: 0.95 }}
              animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
              exit={{ opacity: 0, y: -20, x: '-50%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 380 }}
            >
              <span>{toastState.message}</span>
              {toastState.action && (
                <button
                  onClick={() => {
                    toastState.action!.run();
                    setToast(null);
                  }}
                >
                  {toastState.action.label}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </UIContext.Provider>
  );
}
