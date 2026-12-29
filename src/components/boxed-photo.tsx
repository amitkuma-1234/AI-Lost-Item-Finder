"use client";
/* eslint-disable @next/next/no-img-element -- signed, private, short-lived URLs must not go through a shared image cache */
import { useEffect, useState } from "react";
import type { Box } from "@/lib/types";

/** Photo that zooms towards a box and locks onto it. */
export function BoxedPhoto({ url, width, height, box, alt, zoom = true, className = "" }: { url: string | null; width: number; height: number; box: Box | null; alt: string; zoom?: boolean; className?: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading"), [near, setNear] = useState(false);
  useEffect(() => { if (state !== "ready" || !zoom || !box) return; const t = setTimeout(() => setNear(true), 700); return () => clearTimeout(t); }, [state, zoom, box]);
  if (!url || state === "error") return <div className={`grid aspect-[4/3] place-items-center rounded-2xl border border-line p-6 text-center text-soft ${className}`}>This photo could not be loaded. Refresh to try again.</div>;
  const k = box && near ? Math.min(2.4, Math.max(1, 0.5 / Math.max(box.w, box.h))) : 1;
  const shift = (c: number) => Math.min(0, Math.max(1 - k, 0.5 - c * k)) * 100; // keep the photo's edges out of view
  return <div className={`relative overflow-hidden rounded-2xl bg-black ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
    <div className="zoom absolute inset-0 origin-top-left" style={{ transform: box ? `translate(${shift(box.x + box.w / 2)}%, ${shift(box.y + box.h / 2)}%) scale(${k})` : undefined }}>
      <img src={url} alt={alt} className="h-full w-full" ref={(el) => { if (el?.complete && el.naturalWidth) setState("ready"); }} onLoad={() => setState("ready")} onError={() => setState("error")} />
      {state === "ready" && box && <div className="lock" data-testid="found-box" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}><i /><i /><i /><i /></div>}
    </div>
    {state === "loading" && <div className="sweep" />}
  </div>;
}
