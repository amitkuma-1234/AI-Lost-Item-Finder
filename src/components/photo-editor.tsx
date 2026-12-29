"use client";
/* eslint-disable @next/next/no-img-element */
import { useRouter } from "next/navigation";
import { useRef, useState, type PointerEvent } from "react";
import { addDetection, editDetection, removeDetection, removePhoto, setItemName } from "@/app/(app)/actions";
import type { Box, Detection } from "@/lib/types";
import { Confirm } from "./space-tools";
import { useAction } from "./use-action";

export function PhotoEditor({ photo, url, detections, names, canDelete, focus }: { photo: { id: string; width: number; height: number; space_id: string }; url: string | null; detections: Detection[]; names: Record<string, string>; canDelete: boolean; focus: string | null }) {
  const router = useRouter(), area = useRef<HTMLDivElement>(null), from = useRef<{ x: number; y: number } | null>(null), { busy, error, run } = useAction();
  const [open, setOpen] = useState<string | null>(focus), [drawing, setDrawing] = useState(false), [box, setBox] = useState<Box | null>(null), [label, setLabel] = useState(""), [name, setName] = useState("");
  const current = detections.find((d) => d.id === open) ?? null;
  const choose = (d: Detection | null) => { setOpen(d?.id ?? null); setLabel(d?.label ?? ""); setName(d ? names[d.id] ?? "" : ""); setBox(null); setDrawing(false); };
  const at = (e: PointerEvent) => { const r = area.current!.getBoundingClientRect(), c = (v: number) => Math.min(1, Math.max(0, v)); return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) }; };
  const move = (e: PointerEvent) => { const a = from.current; if (!a) return; const b = at(e); setBox({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }); };
  const usable = box && box.w > 0.01 && box.h > 0.01, style = (b: Box) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });
  // Small boxes go on top so that they stay tappable inside large ones.
  const sorted = [...detections].sort((a, b) => b.w * b.h - a.w * a.h);
  return <div className="grid gap-4">
    <div ref={area} data-testid="canvas" className={`relative overflow-hidden rounded-2xl bg-black select-none ${drawing ? "cursor-crosshair touch-none" : ""}`} style={{ aspectRatio: `${photo.width} / ${photo.height}` }}
      onPointerDown={(e) => { if (!drawing) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = at(e); setBox(null); }} onPointerMove={move} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
      {url ? <img src={url} alt="Your photo" draggable={false} className="h-full w-full" /> : <p className="p-8 text-center text-white">This photo could not be loaded.</p>}
      {!drawing && sorted.map((d) => <button key={d.id} aria-label={names[d.id] ?? d.label} aria-pressed={open === d.id} onClick={() => choose(open === d.id ? null : d)} style={style(d)} className={`absolute cursor-pointer rounded-lg border-2 ${open === d.id ? "border-[4px] border-white bg-white/10" : "border-[#25d8ff]"}`} />)}
      {current && drawing && !box && <div className="absolute rounded-lg border-2 border-dashed border-white/70" style={style(current)} />}{box && <div className="absolute rounded-lg border-[3px] border-[#e07bff]" style={style(box)} />}
    </div>
    {error && <p role="alert" className="text-bad">{error}</p>}
    {drawing ? <form className="card grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!usable) return; run(() => (current ? editDetection(current.id, { label, box }) : addDetection(photo.id, { label, box })), () => choose(null)); }}>
        <p>{usable ? "Drag again to redo the box." : "Drag on the photo to draw a box around the thing."}</p><input className="field" value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={80} aria-label="What is it?" placeholder="What is it? For example: car key" /><div className="flex gap-2"><button className="btn btn-main flex-1" disabled={busy || !usable || !label.trim()}>Save</button><button type="button" className="btn" onClick={() => choose(null)}>Cancel</button></div></form>
    : current ? <div className="card grid gap-3">
        <form className="grid gap-1" onSubmit={(e) => { e.preventDefault(); run(() => editDetection(current.id, { label, box: { x: current.x, y: current.y, w: current.w, h: current.h } })); }}><label htmlFor="label">What is it?</label><div className="flex gap-2"><input id="label" className="field" value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={80} /><button className="btn" disabled={busy || label.trim() === current.label}>Correct</button></div></form>
        <form className="grid gap-1" onSubmit={(e) => { e.preventDefault(); run(() => setItemName(current.id, name)); }}><label htmlFor="own">Your name for it</label><div className="flex gap-2"><input id="own" className="field" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="My car key" /><button className="btn" disabled={busy || !name.trim() || name === names[current.id]}>Save</button></div></form>
        <p className="text-[15px] text-soft">{current.source === "manual" ? "Added or corrected by hand." : `Found by AI, ${Math.round(current.confidence * 100)}% sure.`}</p>
        <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => setDrawing(true)}>Redraw box</button><button className="btn text-bad" disabled={busy} onClick={() => run(() => removeDetection(current.id), () => choose(null))}>Remove</button></div></div>
    : <><p className="text-soft">{detections.length ? "Tap a box or a name to correct it or give it your own name." : "Nothing is marked in this photo yet."}</p><ul className="flex flex-wrap gap-2">{detections.map((d) => <li key={d.id}><button className="chip" onClick={() => choose(d)}>{names[d.id] ?? d.label}</button></li>)}</ul><button className="btn btn-main" onClick={() => { choose(null); setDrawing(true); }}>Mark something the AI missed</button>
        {canDelete && <Confirm label="Delete photo" sure="This deletes the photo and everything marked in it." busy={busy} onYes={() => run(() => removePhoto(photo.id), () => router.replace(`/spaces/${photo.space_id}`))} />}</>}
  </div>;
}
