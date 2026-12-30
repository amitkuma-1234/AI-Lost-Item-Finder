"use client";
import exifr from "exifr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ANGLE_NAME } from "@/lib/rooms";
import type { Angle } from "@/lib/types";
import { PhotoCamera, Sides, type Shot } from "./camera";
import { Icon } from "./icons";
import { RoomScan } from "./room-scan";

type Job = { key: number; name: string; state: "waiting" | "uploading" | "saved" | "checking" | "done" | "failed"; note: string };
/** Shrinks in the browser. Redrawing on a canvas also drops all metadata, GPS included, before upload. */
async function shrink(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.86));
}
const post = async (url: string, body?: FormData) => { const r = await fetch(url, { method: "POST", body }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "Something went wrong."); return j; };
export async function analyze(id: string): Promise<string> { const r = await post(`/api/photos/${id}/analyze`); return `${r.found} thing${r.found === 1 ? "" : "s"} found${r.moved ? `, ${r.moved} moved` : ""}${r.ask ? ". Please confirm a possible move in My things" : ""}`; }
const said = (e: unknown) => (e instanceof TypeError ? "No connection. Try again." : (e as Error).message), LANES = 2; // two at a time keeps phones and the AI service comfortable

/** `open` are photos that are saved but not checked yet, for example because the page was closed too early. */
export function Uploader({ spaceId, name, counts, open }: { spaceId: string; name: string; counts: Partial<Record<Angle, number>>; open: string[] }) {
  const router = useRouter(), pick = useRef<HTMLInputElement>(null), [jobs, setJobs] = useState<Job[]>([]), [camera, setCamera] = useState<"photo" | "scan" | null>(null), [side, setSide] = useState<Angle | null>(null), [fresh, setFresh] = useState<Partial<Record<Angle, number>>>({}), key = useRef(0);
  const files = useRef<{ key: number; file: Blob; angle: Angle | null }[]>([]), saved = useRef<{ key: number; id: string }[]>([]), up = useRef(0), look = useRef(0);
  const set = (k: number, v: Partial<Job>) => setJobs((l) => l.map((j) => (j.key === k ? { ...j, ...v } : j)));
  // Saving comes first and does not wait for the AI, so closing the page later loses no photo.
  async function save() {
    if (up.current >= LANES) return;
    up.current++;
    for (let job = files.current.shift(); job; job = files.current.shift()) try {
      set(job.key, { state: "uploading", note: "Uploading" });
      const taken: Date | undefined = await exifr.parse(job.file, ["DateTimeOriginal"]).then((x) => x?.DateTimeOriginal).catch(() => undefined);
      const small = await shrink(job.file).catch(() => { throw new Error("This file is not a photo we can read."); });
      const f = new FormData(); f.set("file", small, "photo.jpg"); f.set("space_id", spaceId); if (job.angle) f.set("angle", job.angle); if (taken instanceof Date && !isNaN(+taken)) f.set("taken_at", taken.toISOString());
      const { id } = await post("/api/photos", f);
      set(job.key, { state: "saved", note: "Saved. Waiting for its turn" }); saved.current.push({ key: job.key, id }); void check();
    } catch (e) { set(job.key, { state: "failed", note: said(e) }); }
    up.current--; router.refresh();
  }
  async function check() {
    if (look.current >= LANES) return;
    look.current++;
    for (let job = saved.current.shift(); job; job = saved.current.shift()) {
      set(job.key, { state: "checking", note: "Looking for things" });
      try { set(job.key, { state: "done", note: await analyze(job.id) }); } catch (e) { set(job.key, { state: "failed", note: said(e) }); }
      router.refresh();
    }
    look.current--;
  }
  function add(list: (Shot & { name: string })[]) {
    const more = list.map((x) => ({ key: ++key.current, file: x.blob, angle: x.angle, name: x.angle ? `${x.name}, ${ANGLE_NAME[x.angle].toLowerCase()}` : x.name }));
    setJobs((l) => [...more.map((x): Job => ({ key: x.key, name: x.name, state: "waiting", note: "Waiting" })), ...l]); files.current.push(...more); void save(); void save();
  }
  function checkOpen() { const list = open.map((id) => ({ key: ++key.current, id })); setJobs((l) => [...list.map((x, i): Job => ({ key: x.key, name: `Saved photo ${i + 1}`, state: "saved", note: "Waiting for its turn" })), ...l]); saved.current.push(...list); void check(); void check(); }
  const count = (...s: Job["state"][]) => jobs.filter((j) => s.includes(j.state)).length, sending = count("waiting", "uploading"), left = count("saved", "checking") + sending, ended = count("done", "failed");
  useEffect(() => { if (!sending) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", stop); return () => removeEventListener("beforeunload", stop); }, [sending]);
  const live = { ...counts }; for (const [a, n] of Object.entries(fresh) as [Angle, number][]) live[a] = Math.max(live[a] ?? 0, n);
  return <section className="card grid gap-4">
    <button className="scan-card" onClick={() => setCamera("scan")}><span className="scan-orb"><Icon name="scan" size={30} /></span><span className="grid text-left"><b className="font-display text-xl">Scan this room</b><span className="text-[15px] opacity-85">Press start and move. Photos are taken for you.</span></span></button>
    <div className="grid gap-2"><p className="text-center text-soft">Or choose a side first. Add as many photos to each side as you like.</p><Sides value={side} counts={live} onPick={setSide} /></div>
    <div className="grid grid-cols-2 gap-2"><button className="btn px-3" onClick={() => setCamera("photo")}><Icon name="camera" />Take photos</button><button className="btn px-3" onClick={() => pick.current?.click()}><Icon name="plus" />Choose photos</button></div>
    <input ref={pick} type="file" accept="image/*" multiple hidden data-testid="file" onChange={(e) => { add(Array.from(e.target.files ?? []).map((f) => ({ blob: f, name: f.name, angle: side }))); e.target.value = ""; }} />
    {open.length > 0 && !left && <button className="btn btn-main" onClick={checkOpen}>Check {open.length} waiting photo{open.length > 1 ? "s" : ""}</button>}
    {jobs.length > 0 && <div aria-live="polite" className="grid gap-2"><p className="text-soft">{sending ? `Saving ${sending} photo${sending > 1 ? "s" : ""}. Keep this page open.` : left ? `Finding things: ${ended} of ${ended + left} photos done. All photos are saved.` : "All done."}</p>
      {left > 0 && <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full origin-left bg-cyan transition-transform" style={{ transform: `scaleX(${ended / (ended + left)})` }} /></div>}
      <ul className="grid gap-1">{jobs.slice(0, 40).map((j) => <li key={j.key} className="relative flex justify-between gap-3 overflow-hidden rounded-xl bg-line/40 px-3 py-2 text-[15px]"><span className="truncate">{j.name}</span><span className={`text-right ${j.state === "failed" ? "text-bad" : j.state === "done" ? "text-cyan" : "text-soft"}`}>{j.note}</span>{j.state === "checking" && <span className="sweep" />}</li>)}</ul></div>}
    {camera === "photo" && <PhotoCamera side={side} counts={live} onSide={setSide} onClose={() => setCamera(null)} onShot={(s) => { const a = s.angle; if (a) setFresh((f) => ({ ...f, [a]: (live[a] ?? 0) + 1 })); add([{ ...s, name: "Camera photo" }]); }} />}
    {camera === "scan" && <RoomScan name={name} onClose={() => setCamera(null)} onShots={(s) => add(s.map((x, i) => ({ ...x, name: `Scan ${i + 1}` })))} />}
  </section>;
}
