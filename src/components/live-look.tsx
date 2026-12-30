"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Look } from "@/lib/ai";
import type { Box, Lang } from "@/lib/types";
import { grab, hasFrame, useCamera } from "./camera";
import { speak } from "./voice";

const GAP = 3500, MAX = 40; // one frame every few seconds, then a pause, to keep AI cost low
export function LiveLook({ id, name, lang }: { id: string; name: string; lang: Lang }) {
  const { video, state } = useCamera(), [on, setOn] = useState(true), [box, setBox] = useState<(Box & { item: boolean; text: string }) | null>(null), [note, setNote] = useState("Move the camera slowly around the room."), [size, setSize] = useState({ w: 4, h: 3 }), said = useRef("");
  useEffect(() => {
    if (state !== "on" || !on) return;
    let off = false, timer = 0, count = 0; const abort = new AbortController();
    const look = async () => {
      if (off) return;
      if (!document.hidden && !hasFrame(video.current)) { timer = window.setTimeout(look, 300); return; } // no picture yet
      if (++count > MAX) { setOn(false); setNote("Paused to save cost. Tap Continue to keep looking."); return; }
      if (!document.hidden && video.current) try {
        setSize({ w: video.current.videoWidth, h: video.current.videoHeight });
        const f = new FormData(); f.set("file", await grab(video.current, 1024, 0.7), "frame.jpg"); f.set("detection_id", id);
        const res = await fetch("/api/live", { method: "POST", body: f, signal: abort.signal }), r = (await res.json()) as Look & { error?: string };
        if (off) return;
        if (!res.ok) { setNote(r.error ?? "Live look stopped."); if ([401, 404, 429, 503].includes(res.status)) { setOn(false); return; } }
        else if (r.item) { setBox({ ...r.item, item: true, text: name }); setNote(lang === "hi" ? "यह देखो, यहां है!" : lang === "en" ? "Look, here it is!" : "Yeh dekho, yahan hai!"); navigator.vibrate?.([40, 60, 90]); speak(lang === "en" ? "Look, here it is!" : "यह देखो, यहां है!", lang); setOn(false); return; }
        else if (r.landmark) { const n = r.landmark.name[lang]; setBox({ ...r.landmark.box, item: false, text: n }); setNote(lang === "en" ? `I can see the ${n}. Look near it.` : lang === "hi" ? `${n} दिख रहा है। उसके पास देखिए।` : `${n} dikh raha hai. Uske paas dekhiye.`); if (said.current !== r.landmark.name.en) { said.current = r.landmark.name.en; speak(lang === "en" ? `I can see the ${n}. Look near it.` : `${r.landmark.name.hi} दिख रहा है। उसके पास देखिए।`, lang); } }
        else { setBox(null); setNote("Not in view yet. Keep moving slowly."); }
      } catch { if (!off) setNote("Connection problem. Still trying."); }
      if (!off) timer = window.setTimeout(look, GAP);
    };
    void look();
    return () => { off = true; abort.abort(); clearTimeout(timer); };
  }, [state, on, id, lang, name, video]);
  return <div className="fixed inset-0 z-30 flex flex-col bg-black text-white">
    <div className="grid min-h-0 flex-1 place-items-center"><div className="relative max-h-full max-w-full" style={{ aspectRatio: `${size.w} / ${size.h}` }}><video ref={video} playsInline muted className="h-full max-h-[72dvh] w-full" />
      {box && <div key={`${box.x}${box.y}`} className={box.item ? "lock" : "absolute rounded-xl border-2 border-dashed border-white"} style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }}>{box.item && <><i /><i /><i /><i /></>}</div>}{on && state === "on" && <span className="sweep" />}</div></div>
    <div className="grid gap-3 p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-center"><p aria-live="polite" className="text-lg">{state === "blocked" ? "The camera is blocked. Allow it in your browser settings." : state === "starting" ? "Starting camera…" : note}</p><p className="text-[14px] text-white/75">Looking for: {name}. Frames are sent to the AI and not saved. Boxes show the moment of the last frame.</p>
      <div className="flex justify-center gap-2"><Link className="btn border-white/30 bg-white/10 text-white" href={`/guide/${id}?lang=${lang}`}>Back to steps</Link>{!on && <button className="btn btn-main" onClick={() => { setBox(null); setOn(true); }}>{box?.item ? "Look again" : "Continue"}</button>}</div></div></div>;
}
