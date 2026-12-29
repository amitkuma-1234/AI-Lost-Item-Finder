"use client";
import exifr from "exifr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

type Job = { key: number; name: string; state: "waiting" | "uploading" | "checking" | "done" | "failed"; note: string };
/** Shrinks in the browser. Redrawing on a canvas also drops all metadata, GPS included, before upload. */
async function shrink(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.86));
}
const post = async (url: string, body?: FormData) => { const r = await fetch(url, { method: "POST", body }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "Something went wrong."); return j; };
export async function analyze(id: string): Promise<string> { const r = await post(`/api/photos/${id}/analyze`); return `${r.found} thing${r.found === 1 ? "" : "s"} found${r.moved ? `, ${r.moved} moved` : ""}${r.ask ? ". Please confirm a possible move in My things" : ""}`; }

export function Uploader({ spaceId }: { spaceId: string }) {
  const router = useRouter(), pick = useRef<HTMLInputElement>(null), [jobs, setJobs] = useState<Job[]>([]), [camera, setCamera] = useState<"photo" | "scan" | null>(null), key = useRef(0);
  const queue = useRef<{ key: number; file: Blob }[]>([]), running = useRef(0);
  const set = (k: number, v: Partial<Job>) => setJobs((l) => l.map((j) => (j.key === k ? { ...j, ...v } : j)));
  async function work() {
    if (running.current >= 2) return; // two at a time keeps phones and the AI service comfortable
    running.current++;
    for (let job = queue.current.shift(); job; job = queue.current.shift()) {
      const k = job.key;
      try {
        set(k, { state: "uploading", note: "Uploading" });
        const taken: Date | undefined = await exifr.parse(job.file, ["DateTimeOriginal"]).then((x) => x?.DateTimeOriginal).catch(() => undefined);
        const small = await shrink(job.file).catch(() => { throw new Error("This file is not a photo we can read."); });
        const f = new FormData(); f.set("file", small, "photo.jpg"); f.set("space_id", spaceId); if (taken instanceof Date && !isNaN(+taken)) f.set("taken_at", taken.toISOString());
        const { id } = await post("/api/photos", f);
        router.refresh(); set(k, { state: "checking", note: "Looking for things" });
        set(k, { state: "done", note: await analyze(id) });
      } catch (e) { set(k, { state: "failed", note: e instanceof TypeError ? "No connection. Try again." : (e as Error).message }); }
      router.refresh();
    }
    running.current--;
  }
  function add(files: { blob: Blob; name: string }[]) {
    const list = files.map((f) => ({ key: ++key.current, file: f.blob, name: f.name }));
    setJobs((l) => [...list.map((x): Job => ({ key: x.key, name: x.name, state: "waiting", note: "Waiting" })), ...l]); queue.current.push(...list); void work(); void work();
  }
  const left = jobs.filter((j) => !["done", "failed"].includes(j.state)).length;
  return <section className="card grid gap-3">
    <div className="grid grid-cols-2 gap-2"><button className="btn btn-main" onClick={() => setCamera("photo")}><Icon name="camera" />Take photo</button><button className="btn" onClick={() => pick.current?.click()}><Icon name="plus" />Choose photos</button><button className="btn col-span-2" onClick={() => setCamera("scan")}>Scan the whole room</button></div>
    <input ref={pick} type="file" accept="image/*" multiple hidden data-testid="file" onChange={(e) => { add(Array.from(e.target.files ?? []).map((f) => ({ blob: f, name: f.name }))); e.target.value = ""; }} />
    {jobs.length > 0 && <div aria-live="polite" className="grid gap-2"><p className="text-soft">{left ? `Working on ${left} photo${left > 1 ? "s" : ""}. Keep this page open.` : "All done."}</p>
      <ul className="grid gap-1">{jobs.slice(0, 30).map((j) => <li key={j.key} className="relative flex justify-between gap-3 overflow-hidden rounded-xl bg-line/40 px-3 py-2 text-[15px]"><span className="truncate">{j.name}</span><span className={`text-right ${j.state === "failed" ? "text-bad" : j.state === "done" ? "text-cyan" : "text-soft"}`}>{j.note}</span>{j.state === "checking" && <span className="sweep" />}</li>)}</ul></div>}
    {camera && <Camera scan={camera === "scan"} onClose={() => setCamera(null)} onShots={(b) => add(b.map((blob, i) => ({ blob, name: camera === "scan" ? `Scan ${i + 1}` : "Camera photo" })))} />}
  </section>;
}

export const grab = (v: HTMLVideoElement, edge: number, q: number) => new Promise<Blob>((ok, no) => {
  const k = Math.min(1, edge / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height); c.toBlob((b) => (b ? ok(b) : no(new Error("frame"))), "image/jpeg", q);
});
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
const SHOTS = 8, GAP = 1800;
function Camera({ scan, onClose, onShots }: { scan: boolean; onClose: () => void; onShots: (b: Blob[]) => void }) {
  const { video, state } = useCamera(), [count, setCount] = useState(0), [busy, setBusy] = useState(false), alive = useRef(true), stop = useRef(false), box = useRef<HTMLDialogElement>(null);
  useEffect(() => { alive.current = true; box.current?.showModal(); return () => { alive.current = false; }; }, []);
  async function shoot() {
    setBusy(true); stop.current = false; const shots: Blob[] = [];
    for (let i = 0; i < (scan ? SHOTS : 1) && alive.current && !stop.current; i++) { shots.push(await grab(video.current!, 2048, 0.9)); setCount((c) => c + 1); navigator.vibrate?.(20); if (scan) await new Promise((r) => setTimeout(r, GAP)); }
    if (shots.length) onShots(shots);
    setBusy(false); if (scan && alive.current) onClose();
  }
  return <dialog ref={box} onClose={onClose} aria-label={scan ? "Room scan" : "Camera"} className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-black text-white"><div className="flex h-full flex-col">
    <div className="relative min-h-0 flex-1"><video ref={video} playsInline muted className="h-full w-full object-contain" />{state !== "on" && <p className="absolute inset-0 grid place-items-center p-8 text-center">{state === "starting" ? "Starting camera…" : "The camera is blocked. Allow it in your browser settings, or choose photos instead."}</p>}{busy && scan && <span className="sweep" />}</div>
    <div className="grid gap-3 p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-center"><p aria-live="polite">{scan ? (busy ? `Turn slowly. Photo ${count} of ${SHOTS}` : `Stand in the middle and turn slowly. ${SHOTS} photos are taken and each one is checked.`) : count ? `${count} photo${count > 1 ? "s" : ""} added` : "Keep things in focus and well lit."}</p>
      <div className="flex justify-center gap-3"><button className="btn border-white/30 bg-white/10 text-white" onClick={onClose}>{count && !scan ? "Done" : "Close"}</button>{busy && scan ? <button className="btn btn-main" onClick={() => { stop.current = true; }}>Finish now</button> : <button className="btn btn-main" disabled={state !== "on" || busy} onClick={shoot}>{scan ? "Start scan" : "Take photo"}</button>}</div></div>
  </div></dialog>;
}
