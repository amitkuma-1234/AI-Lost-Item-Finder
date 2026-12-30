"use client";
import { useSyncExternalStore } from "react";
const told = new Set<() => void>();
const watch = (f: () => void) => { told.add(f); return () => { told.delete(f); }; };
/** An on/off choice kept in this browser. On until the user turns it off. */
export function usePref(name: "motion" | "sound"): [boolean, (on: boolean) => void] {
  const key = `blifark-${name}`, on = useSyncExternalStore(watch, () => { try { return localStorage.getItem(key) !== "off"; } catch { return true; } }, () => true);
  return [on, (v) => { try { localStorage.setItem(key, v ? "on" : "off"); } catch { /* private mode: only for now */ } told.forEach((f) => f()); }];
}
