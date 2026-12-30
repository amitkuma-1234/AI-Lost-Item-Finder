"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addContainer, addSpace, removeContainer, renameContainer } from "@/app/(app)/actions";
import { Confirm } from "./space-tools";
import { useAction } from "./use-action";

const HOUSE = [["Bedroom", "bedroom"], ["Kitchen", "kitchen"], ["Hall", "living"], ["Bathroom", "bathroom"], ["Study room", "study"], ["Store room", "other"]], WORK = [["Cabin", "office"], ["Meeting room", "office"], ["Reception", "office"], ["Store room", "other"], ["Pantry", "kitchen"], ["Toilet", "bathroom"]];
export function AddContainer({ have }: { have: string[] }) {
  const router = useRouter(), [name, setName] = useState(""), { busy, error, run } = useAction(), left = ["Home", "Office", "Shop"].filter((n) => !have.includes(n));
  const add = (n: string) => run(() => addContainer(n), (r) => { setName(""); if (r.value) router.push(`/containers/${r.value}`); });
  return <section className="card grid gap-3"><h2>Add a place</h2><p className="text-soft">A place holds rooms, for example Home with a kitchen, a hall and bedrooms.</p>
    {left.length > 0 && <div className="flex flex-wrap gap-2">{left.map((n) => <button key={n} className="chip" disabled={busy} onClick={() => add(n)}>{n}</button>)}</div>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(name); }}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required aria-label="Place name" placeholder="Another name, like Farmhouse" /><button className="btn btn-main" disabled={busy}>Add</button></form>
    {error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
export function AddRoom({ container, title, have }: { container: string; title: string; have: string[] }) {
  const [name, setName] = useState(""), { busy, error, run } = useAction(), left = (/office|shop|work|daftar|dukaan/i.test(title) ? WORK : HOUSE).filter(([n]) => !have.includes(n));
  return <section className="card grid gap-3"><h2>Add a room</h2>
    {left.length > 0 && <div className="flex flex-wrap gap-2">{left.map(([n, k]) => <button key={n} className="chip" disabled={busy} onClick={() => run(() => addSpace(n, k, container))}>{n}</button>)}</div>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => addSpace(name, "other", container), () => setName("")); }}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required aria-label="Room name" placeholder="Any name, like Amit Room" /><button className="btn btn-main" disabled={busy}>Add</button></form>
    {error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
export function ContainerTools({ id, name }: { id: string; name: string }) {
  const [value, setValue] = useState(name), { busy, error, run } = useAction();
  return <section className="card grid gap-4"><h2>Place settings</h2><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => renameContainer(id, value)); }}><input className="field" value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} required aria-label="New place name" /><button className="btn" disabled={busy || value.trim() === name}>Rename</button></form>
    <Confirm label="Delete place" sure={`This deletes ${name}, all its rooms and all their photos for good.`} busy={busy} onYes={() => run(() => removeContainer(id))} />{error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
