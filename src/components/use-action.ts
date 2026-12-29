"use client";
import { useState, useTransition } from "react";
import type { Result } from "@/app/(app)/actions";
/** Runs a server action with a busy flag and a readable error. */
export function useAction() {
  const [busy, start] = useTransition(), [error, setError] = useState("");
  const run = (job: () => Promise<Result>, done?: (r: Result) => void) => start(async () => {
    setError("");
    try { const r = await job(); if (r?.error) setError(r.error); else done?.(r ?? {}); }
    catch (e) { if (e && typeof e === "object" && "digest" in e) throw e; setError("No connection. Please try again."); }
  });
  return { busy, error, run };
}
