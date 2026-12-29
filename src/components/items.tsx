"use client";
import Link from "next/link";
import { useState } from "react";
import { answerMove, editItem, removeItem } from "@/app/(app)/actions";
import type { Detection, Item } from "@/lib/types";
import { BoxedPhoto } from "./boxed-photo";
import { Confirm } from "./space-tools";
import { useAction } from "./use-action";

export type Place = { detection: Detection; room: string; when: string; url: string | null; width: number; height: number };
const Shot = ({ p, alt }: { p: Place; alt: string }) => <BoxedPhoto url={p.url} width={p.width} height={p.height} box={p.detection} alt={alt} />;
export function MoveQuestion({ item, now, last }: { item: Item; now: Place; last: Place | null }) {
  const { busy, error, run } = useAction();
  return <article className="card grid gap-3 border-violet" data-testid="question"><h2>Is this your {item.name}?</h2>
    <div className="grid grid-cols-2 gap-2">{last && <figure><Shot p={last} alt={`${item.name} before`} /><figcaption className="pt-1 text-[15px] text-soft">Before: {last.room}, {last.when}</figcaption></figure>}<figure><Shot p={now} alt={`Possible ${item.name}`} /><figcaption className="pt-1 text-[15px] text-soft">New: {now.room}, {now.when}</figcaption></figure></div>
    <div className="flex gap-2"><button className="btn btn-main flex-1" disabled={busy} onClick={() => run(() => answerMove(item.id, now.detection.id, true))}>Yes, it is mine</button><button className="btn flex-1" disabled={busy} onClick={() => run(() => answerMove(item.id, now.detection.id, false))}>No</button></div>{error && <p role="alert" className="text-bad">{error}</p>}</article>;
}
export function ItemCard({ item, places }: { item: Item; places: Place[] }) {
  const [name, setName] = useState(item.name), [carry, setCarry] = useState(item.carry), [edit, setEdit] = useState(false), { busy, error, run } = useAction(), [now, ...old] = places;
  return <article className="card grid gap-3" data-testid="item"><div className="flex items-start justify-between gap-3"><div><h2 className="break-words">{item.name}</h2><p className="text-soft">{now ? `Last seen in ${now.room}, ${now.when}` : "No photo of it is left. Take a new one and name it again."}</p></div><button className="chip" onClick={() => setEdit(!edit)} aria-expanded={edit}>Edit</button></div>
    {now && <><Shot p={now} alt={`${item.name} in ${now.room}`} /><Link className="btn btn-main" href={`/guide/${now.detection.id}`}>Take me there</Link></>}
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-[#7a2ff0]" checked={carry} disabled={busy} onChange={(e) => { const v = e.target.checked; setCarry(v); run(async () => { const r = await editItem(item.id, { carry: v }).catch(() => ({ error: "No connection. Please try again." })); if (r.error) setCarry(!v); return r; }); }} />I take this when I leave home</label>
    {old.length > 0 && <details><summary className="min-h-11 cursor-pointer py-2 text-cyan">Earlier places ({old.length})</summary><ul className="grid gap-1">{old.map((p) => <li key={p.detection.id}><Link className="block py-2 underline underline-offset-4" href={`/photos/${p.detection.photo_id}`}>{p.room}, {p.when}</Link></li>)}</ul></details>}
    {edit && <div className="grid gap-3"><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => editItem(item.id, { name }), () => setEdit(false)); }}><input className="field" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} aria-label="Item name" /><button className="btn" disabled={busy}>Save</button></form><Confirm label="Forget this item" sure="The name and its history are removed. Photos stay." busy={busy} onYes={() => run(() => removeItem(item.id))} /></div>}
    {error && <p role="alert" className="text-bad">{error}</p>}</article>;
}
