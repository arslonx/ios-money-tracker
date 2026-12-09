import { useState, useSyncExternalStore } from 'react';

/**
 * A value typed on the in-app keyboards. Kept outside React state so a keystroke re-renders only
 * what shows it, not the whole sheet.
 */
export interface ValueBuffer<T> {
  get(): T;
  set(next: T | ((v: T) => T)): void;
  subscribe(fn: () => void): () => void;
}
export type TextBuffer = ValueBuffer<string>;

export function createBuffer<T>(initial: T): ValueBuffer<T> {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      const v = typeof next === 'function' ? (next as (v: T) => T)(value) : next;
      if (v === value) return;
      value = v;
      subs.forEach((fn) => fn());
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useBuffer<T>(initial: T): ValueBuffer<T> {
  return useState(() => createBuffer(initial))[0];
}

/** Re-renders only when the selected value changes. */
export function useBufferValue<T, R = T>(buf: ValueBuffer<T>, select: (v: T) => R = (v) => v as unknown as R): R {
  return useSyncExternalStore(buf.subscribe, () => select(buf.get()));
}
