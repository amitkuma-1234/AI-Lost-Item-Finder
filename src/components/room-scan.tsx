"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { change, EYE, facing, FAST, gray, MAX_SHOTS, SECTORS, shouldShoot } from "@/lib/scan";
import { CameraNote, grab, hasFrame, useCamera, type Shot } from "./camera";

type Pic = Shot & { key: number; url: string; sector: number | null; off: boolean };
type Motion = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
const TIPS = ["Hold the phone upright and turn slowly.", "Keep turning until you are back where you started.", "Now tilt up: shelves, hooks and cupboards.", "Tilt down: floor, under the bed and corners.", "Walk to the other side and turn again."];

/** Films nothing: while the phone moves, it takes a sharp photo of each new view. The user checks the photos before they are saved. */
export function RoomScan({ name, onClose, onShots }: { name: string; onClose: () => void; onShots: (s: Shot[]) => void }) {
  const { video, state } = useCamera(), box = useRef<HTMLDialogElement>(null), strip = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"ready" | "scanning" | "review">("ready"), [pics, setPics] = useState<Pic[]>([]), [fast, setFast] = useState(false), [compass, setCompass] = useState<number | null>(null);
  const face = useRef<ReturnType<typeof facing> | null>(null), all = useRef<Pic[]>([]), last = useRef<{ eye: Float32Array; at: number } | null>(null), key = useRef(0);
  const keep = (p: Pic[]) => { all.current = p; setPics(p); };
  useEffect(() => { box.current?.showModal(); return () => all.current.forEach((p) => URL.revokeObjectURL(p.url)); }, []);
  useEffect(() => {
    if (mode === "ready") return;
    const turn = (e: DeviceOrientationEvent) => { if (e.alpha === null || e.beta === null || e.gamma === null) return; face.current = facing(e.alpha, e.beta, e.gamma); setCompass(face.current.sector); };
    addEventListener("deviceorientation", turn); return () => removeEventListener("deviceorientation", turn);
  }, [mode]);
  useEffect(() => {
    if (mode !== "scanning") return;
    let off = false, busy = false, before: Float32Array | null = null, lock: WakeLockSentinel | undefined;
    navigator.wakeLock?.request("screen").then((l) => { if (off) void l.release(); else lock = l; }).catch(() => {});
    const c = document.createElement("canvas"); c.width = EYE.w; c.height = EYE.h; const g = c.getContext("2d", { willReadFrequently: true })!;
    const timer = setInterval(async () => {
      const v = video.current; if (off || busy || !hasFrame(v) || document.hidden) return;
      g.drawImage(v, 0, 0, EYE.w, EYE.h); const eye = gray(g.getImageData(0, 0, EYE.w, EYE.h).data), shake = before ? change(eye, before) : 0; before = eye; setFast(shake >= FAST);
      if (last.current && !shouldShoot({ moved: change(eye, last.current.eye), shake, since: Date.now() - last.current.at })) return;
      busy = true;
      try {
        const blob = await grab(v, 2048, 0.88); if (off) return;
        last.current = { eye, at: Date.now() }; navigator.vibrate?.(15);
        keep([...all.current, { key: ++key.current, blob, url: URL.createObjectURL(blob), angle: face.current?.tilt ?? null, sector: face.current && !face.current.tilt ? face.current.sector : null, off: false }]);
        strip.current?.scrollTo({ left: 1e6, behavior: "smooth" });
        if (all.current.length >= MAX_SHOTS) setMode("review");
      } catch { /* one lost frame; the next view comes soon */ } finally { busy = false; }
    }, 200);
    return () => { off = true; clearInterval(timer); void lock?.release().catch(() => {}); };
  }, [mode, video]);
  async function start() {
    const M = typeof DeviceOrientationEvent === "undefined" ? undefined : (DeviceOrientationEvent as Motion);
    await M?.requestPermission?.().catch(() => {}); // iPhones ask once; the scan works without it
    setMode("scanning");
  }
  const seen = new Set(pics.map((p) => p.sector).filter((s) => s !== null)), chosen = pics.filter((p) => !p.off), n = pics.length;
  const tip = fast ? "Too fast. Move a little slower." : compass !== null && seen.size < SECTORS - 2 ? TIPS[seen.size < 2 ? 0 : 1] : TIPS[Math.min(TIPS.length - 1, compass === null ? Math.floor(n / 5) : pics.some((p) => p.angle === "up") ? (pics.some((p) => p.angle === "down") ? 4 : 3) : 2)];

  return <dialog ref={box} onClose={onClose} aria-label="Room scan" className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-black text-white"><div className="flex h-full flex-col">
    <div className={`relative min-h-0 flex-1 overflow-hidden ${mode === "review" ? "hidden" : ""}`}>
      <video ref={video} playsInline muted className="h-full w-full object-cover" />{state !== "on" && <CameraNote state={state} />}
      {state === "on" && <><div aria-hidden="true" className={`scan-frame ${mode === "scanning" ? "live" : ""}`}><i /><i /><i /><i /></div>{mode === "scanning" && <span className="scan-line" />}{n > 0 && mode === "scanning" && <span key={n} className="flash" />}</>}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-4 pt-[max(16px,env(safe-area-inset-top))]"><p className="flex items-center gap-2 text-lg font-semibold">{mode === "scanning" && <span className="rec" />}{name}</p>{n > 0 && <Ring seen={seen} at={compass} n={n} />}</div>
      {mode === "scanning" && <p aria-live="polite" className={`absolute inset-x-6 bottom-4 rounded-2xl px-4 py-3 text-center text-lg ${fast ? "bg-[#8a1230]" : "bg-black/65"}`}>{tip}</p>}
    </div>
    {mode === "review" && <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-[max(16px,env(safe-area-inset-top))]"><h2>{chosen.length} photo{chosen.length === 1 ? "" : "s"} of {name}</h2><p className="mt-1 text-white/75">Tap a blurred photo to leave it out.</p>
      <ul className="mt-4 grid grid-cols-3 gap-2">{pics.map((p, i) => <li key={p.key}><button type="button" aria-pressed={!p.off} aria-label={`Photo ${i + 1}`} onClick={() => keep(all.current.map((x) => (x.key === p.key ? { ...x, off: !x.off } : x)))} className={`block w-full overflow-hidden rounded-xl border-2 ${p.off ? "border-transparent opacity-30" : "border-[#25d8ff]"}`}><img src={p.url} alt="" className="aspect-square w-full object-cover" /></button></li>)}</ul></div>}
    <div className="grid gap-3 p-4 pb-[max(20px,env(safe-area-inset-bottom))]">
      {mode === "scanning" && <div ref={strip} className="flex h-16 gap-2 overflow-x-auto">{pics.map((p) => <img key={p.key} src={p.url} alt="" className="rise h-16 w-16 flex-none rounded-xl object-cover" />)}</div>}
      {mode === "ready" && <p className="text-center">Press Start and walk slowly through the room. Photos are taken by themselves whenever the view changes, up to {MAX_SHOTS}.</p>}
      {mode === "scanning" && <p className="text-center" data-testid="scan-count">{n} of {MAX_SHOTS} photos</p>}
      <div className="flex flex-wrap justify-center gap-3">
        {mode === "ready" && <><button className="btn border-white/30 bg-white/10 text-white" onClick={onClose}>Close</button><button className="btn btn-main px-8" disabled={state !== "on"} onClick={start}>Start scan</button></>}
        {mode === "scanning" && <button className="btn btn-main px-8" disabled={!n} onClick={() => setMode("review")}>Finish</button>}
        {mode === "review" && <><button className="btn border-white/30 bg-white/10 text-white" onClick={onClose}>Discard</button>{n < MAX_SHOTS && <button className="btn border-white/30 bg-white/10 text-white" onClick={() => setMode("scanning")}>Scan more</button>}<button className="btn btn-main" disabled={!chosen.length} onClick={() => { onShots(chosen.map(({ blob, angle }) => ({ blob, angle }))); onClose(); }}>Save {chosen.length} photo{chosen.length === 1 ? "" : "s"}</button></>}
      </div></div>
  </div></dialog>;
}
/** How much of the room has been seen. The parts light up only when the phone has a motion sensor. */
function Ring({ seen, at, n }: { seen: Set<number | null>; at: number | null; n: number }) {
  const arc = (i: number) => { const a = ((i + 0.08) / SECTORS) * 2 * Math.PI, b = ((i + 0.92) / SECTORS) * 2 * Math.PI, p = (t: number) => `${32 + 27 * Math.sin(t)} ${32 - 27 * Math.cos(t)}`; return `M${p(a)}A27 27 0 0 1 ${p(b)}`; };
  return <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={at === null ? `${n} photos` : `${seen.size} of ${SECTORS} directions seen`}><circle cx="32" cy="32" r="31" fill="#000a" />{at !== null && Array.from({ length: SECTORS }, (_, i) => <path key={i} d={arc(i)} fill="none" strokeWidth={i === at ? 7 : 4} stroke={seen.has(i) ? "#25d8ff" : "#ffffff40"} />)}<text x="32" y="39" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff">{n}</text></svg>;
}
