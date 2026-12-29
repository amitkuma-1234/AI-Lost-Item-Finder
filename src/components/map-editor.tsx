"use client";
import { useState } from "react";
import { removeLink, saveLink } from "@/app/(app)/actions";
import type { SpaceLink } from "@/lib/types";
import { useAction } from "./use-action";
export function MapEditor({ rooms, links }: { rooms: { id: string; name: string }[]; links: SpaceLink[] }) {
  const [from, setFrom] = useState(rooms[0]?.id ?? ""), [to, setTo] = useState(rooms[1]?.id ?? ""), [hint, setHint] = useState(""), { busy, error, run } = useAction(), name = (id: string) => rooms.find((r) => r.id === id)?.name ?? "";
  const pick = (label: string, value: string, set: (v: string) => void) => <label className="grid gap-1">{label}<select className="field" value={value} onChange={(e) => set(e.target.value)}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>;
  return <><form className="card grid gap-3" onSubmit={(e) => { e.preventDefault(); run(() => saveLink(from, to, hint), () => setHint("")); }}><h2>Add a way</h2><div className="grid grid-cols-2 gap-2">{pick("From", from, setFrom)}{pick("To", to, setTo)}</div><label className="grid gap-1">What should I say?<input className="field" value={hint} onChange={(e) => setHint(e.target.value)} required maxLength={160} placeholder="Hall se left wale darwaze mein jaiye" /></label><button className="btn btn-main" disabled={busy || from === to}>Save</button>{error && <p role="alert" className="text-bad">{error}</p>}</form>
    {links.length ? <ul className="grid gap-2">{links.map((l) => <li key={l.from_space + l.to_space} className="card flex items-center justify-between gap-3"><div><p className="font-semibold">{name(l.from_space)} to {name(l.to_space)}</p><p className="text-soft">{l.hint}</p></div><button className="chip text-bad" disabled={busy} onClick={() => run(() => removeLink(l.from_space, l.to_space))}>Remove</button></li>)}</ul> : <p className="text-center text-soft">No ways added yet. Guidance still works, using only what is visible in the photo.</p>}</>;
}
