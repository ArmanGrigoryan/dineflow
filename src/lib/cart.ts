"use client";

import { useSyncExternalStore } from "react";

// Cart lives in the browser only (localStorage). Prices are never stored here; the server prices every line at checkout.
export type CartLine = { itemId: string; options: string[]; quantity: number };
const KEY = "dineflow-cart-v1";
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: CartLine[] } = { raw: null, value: [] };

export const lineKey = (l: { itemId: string; options: string[] }) => `${l.itemId}|${[...l.options].sort().join(",")}`;

function read(): CartLine[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === cache.raw) return cache.value;
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    const value = Array.isArray(parsed)
      ? parsed.filter((l) => typeof l.itemId === "string" && Array.isArray(l.options) && Number.isInteger(l.quantity) && l.quantity > 0)
      : [];
    cache = { raw, value };
    return value;
  } catch {
    return [];
  }
}

function write(lines: CartLine[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* storage blocked: the cart simply will not persist */
  }
  listeners.forEach((l) => l());
}

export const cart = {
  add(itemId: string, options: string[], quantity = 1) {
    const lines = [...read()];
    const k = lineKey({ itemId, options });
    const i = lines.findIndex((l) => lineKey(l) === k);
    if (i >= 0) lines[i] = { ...lines[i], quantity: Math.min(20, lines[i].quantity + quantity) };
    else lines.push({ itemId, options, quantity: Math.min(20, quantity) });
    write(lines);
  },
  set(key: string, quantity: number) {
    write(read().flatMap((l) => (lineKey(l) !== key ? [l] : quantity > 0 ? [{ ...l, quantity: Math.min(20, quantity) }] : [])));
  },
  remove(key: string) {
    write(read().filter((l) => lineKey(l) !== key));
  },
  removeMany(keys: string[]) {
    write(read().filter((l) => !keys.includes(lineKey(l))));
  },
  clear() {
    write([]);
  },
};

const EMPTY: CartLine[] = [];
export function useCart(): CartLine[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      window.addEventListener("storage", cb);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", cb);
      };
    },
    read,
    () => EMPTY,
  );
}
