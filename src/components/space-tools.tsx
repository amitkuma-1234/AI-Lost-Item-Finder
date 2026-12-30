"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createInvite, leaveSpace, moveSpace, removeMember, removeSpace, renameSpace } from "@/app/(app)/actions";
import { analyze } from "@/lib/check";
import { useAction } from "./use-action";

/** `shown` is the reason the photo card already displays, so it is not repeated here. */
export function Retry({ id, label, shown }: { id: string; label: string; shown?: string | null }) {
  const router = useRouter(), [note, setNote] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  return <><button className="btn w-full" disabled={busy} onClick={async () => { setBusy(true); setError(""); setNote("Checking…"); try { setNote(await analyze(id)); } catch (e) { setNote(""); setError(e instanceof TypeError ? "No connection. Try again." : (e as Error).message); } setBusy(false); router.refresh(); }}>{note || label}</button>{error && error !== shown && <p role="alert" className="px-1 pt-2 text-[15px] text-bad">{error}</p>}</>;
}
/** A delete button that asks once more in place. */
export function Confirm({ label, sure, onYes, busy }: { label: string; sure: string; onYes: () => void; busy?: boolean }) {
  const [ask, setAsk] = useState(false);
  return ask ? <div role="group" className="grid gap-2"><p>{sure}</p><div className="flex gap-2"><button className="btn border-bad text-bad" disabled={busy} onClick={onYes}>Yes, {label.toLowerCase()}</button><button className="btn" autoFocus onClick={() => setAsk(false)}>Keep</button></div></div> : <button className="btn text-bad" onClick={() => setAsk(true)}>{label}</button>;
}
export function SpaceTools({ id, container, containers, name, owner, members }: { id: string; container: string; containers: { id: string; name: string }[]; name: string; owner: boolean; members: { id: string; name: string }[] }) {
  const [value, setValue] = useState(name), [link, setLink] = useState(""), [copied, setCopied] = useState(false), { busy, error, run } = useAction();
  if (!owner) return <section className="card grid gap-3"><h2>Shared with you</h2><p className="text-soft">You can see this room and add photos to it.</p><Confirm label="Leave room" sure="You will no longer see its photos." busy={busy} onYes={() => run(() => leaveSpace(id))} />{error && <p role="alert" className="text-bad">{error}</p>}</section>;
  return <section className="card grid gap-4"><h2>Family and settings</h2>
    {members.length > 0 && <ul className="grid gap-2">{members.map((m) => <li key={m.id} className="flex items-center justify-between gap-3"><span>{m.name || "Family member"}</span><button className="chip text-bad" disabled={busy} onClick={() => run(() => removeMember(id, m.id))}>Remove</button></li>)}</ul>}
    {link ? <div className="grid gap-2"><p className="text-soft">Send this link to one person. It works once and expires in 3 days.</p><div className="flex gap-2"><input className="field" readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} /><button className="btn" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>{copied ? "Copied" : "Copy"}</button></div></div>
      : <button className="btn" disabled={busy} onClick={() => run(() => createInvite(id), (r) => { setCopied(false); setLink(location.origin + r.value); })}>Invite family to this room</button>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => renameSpace(id, value)); }}><input className="field" value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} required aria-label="Room name" /><button className="btn" disabled={busy || value.trim() === name}>Rename</button></form>
    {containers.length > 1 && <label className="grid gap-1">This room is in<select className="field" value={container} disabled={busy} onChange={(e) => run(() => moveSpace(id, e.target.value))}>{containers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
    <Confirm label="Delete room" sure={`This deletes ${name} and all its photos for good.`} busy={busy} onYes={() => run(() => removeSpace(id, container))} />{error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
