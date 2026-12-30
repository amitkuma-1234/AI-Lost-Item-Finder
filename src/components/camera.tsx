"use client";
import { useEffect, useRef, useState } from "react";
import { ANGLE_NAME, ANGLES } from "@/lib/rooms";
import type { Angle } from "@/lib/types";

export type Shot = { blob: Blob; angle: Angle | null };
export const grab = (v: HTMLVideoElement, edge: number, q: number) => new Promise<Blob>((ok, no) => {
  const k = Math.min(1, edge / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height); c.toBlob((b) => (b ? ok(b) : no(new Error("frame"))), "image/jpeg", q);
});
/** Chrome reports a tiny empty picture until the camera sends its first real frame. */
export const hasFrame = (v: HTMLVideoElement | null): v is HTMLVideoElement => !!v && v.videoWidth > 32 && v.videoHeight > 32;
export function useCamera() {
  const video = useRef<HTMLVideoElement>(null), [state, setState] = useState<"starting" | "on" | "blocked">("starting");
  useEffect(() => {
    let stream: MediaStream | undefined, off = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (off) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!; v.srcObject = stream; await v.play(); setState("on");
      } catch { if (!off) setState("blocked"); }
    })();
    return () => { off = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { video, state };
}
export const CameraNote = ({ state }: { state: "starting" | "blocked" }) => <p className="absolute inset-0 grid place-items-center p-8 text-center">{state === "starting" ? "Starting camera…" : "The camera is blocked. Allow it in your browser settings, or choose photos instead."}</p>;

/** Which side of the room the next photos show. The number is how many photos that side already has. */
export function Sides({ value, counts, onPick, dark }: { value: Angle | null; counts: Partial<Record<Angle, number>>; onPick: (a: Angle | null) => void; dark?: boolean }) {
  return <div role="group" aria-label="Side of the room" className="flex flex-wrap justify-center gap-2">{ANGLES.map((a) => <button key={a} type="button" aria-pressed={value === a} onClick={() => onPick(value === a ? null : a)} className={`chip gap-2 ${dark ? "border-white/30 bg-black/50 text-white" : ""}`}>{ANGLE_NAME[a]}{counts[a] ? <span className="rounded-full bg-cyan/20 px-2 text-[13px]">{counts[a]}</span> : null}</button>)}</div>;
}

export function PhotoCamera({ side, counts, onSide, onShot, onClose }: { side: Angle | null; counts: Partial<Record<Angle, number>>; onSide: (a: Angle | null) => void; onShot: (s: Shot) => void; onClose: () => void }) {
  const { video, state } = useCamera(), box = useRef<HTMLDialogElement>(null), [taken, setTaken] = useState(0), [busy, setBusy] = useState(false);
  useEffect(() => { box.current?.showModal(); }, []);
  const next = ANGLES.find((a) => !counts[a]);
  async function shoot() { if (!hasFrame(video.current)) return; setBusy(true); try { onShot({ blob: await grab(video.current, 2048, 0.9), angle: side }); setTaken((n) => n + 1); navigator.vibrate?.(20); } finally { setBusy(false); } }
  return <dialog ref={box} onClose={onClose} aria-label="Camera" className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-black text-white"><div className="flex h-full flex-col">
    <div className="relative min-h-0 flex-1"><video ref={video} playsInline muted className="h-full w-full object-contain" />{state !== "on" && <CameraNote state={state} />}{taken > 0 && <span key={taken} className="flash" />}</div>
    <div className="grid gap-3 p-4 pb-[max(20px,env(safe-area-inset-bottom))] text-center"><Sides value={side} counts={counts} onPick={onSide} dark />
      <p aria-live="polite">{taken ? `${taken} photo${taken > 1 ? "s" : ""} added. ${next ? `Next side: ${ANGLE_NAME[next]}.` : "Every side has a photo."}` : "Choose a side, then take as many photos as you like."}</p>
      <div className="flex justify-center gap-3"><button className="btn border-white/30 bg-white/10 text-white" onClick={onClose}>{taken ? "Done" : "Close"}</button><button className="btn btn-main" disabled={state !== "on" || busy} onClick={shoot}>Take photo</button></div></div>
  </div></dialog>;
}
