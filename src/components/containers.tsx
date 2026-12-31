"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { addContainer, addSpace, removeContainer, removeSpace, renameContainer } from "@/app/(app)/actions";
import { concept, words } from "@/lib/words";
import { Icon } from "./icons";
import { Confirm, Deletable } from "./space-tools";
import { useAction } from "./use-action";

const HOUSE = [["Bedroom", "bedroom"], ["Kitchen", "kitchen"], ["Hall", "living"], ["Bathroom", "bathroom"], ["Study room", "study"], ["Store room", "other"]], WORK = [["Cabin", "office"], ["Meeting room", "office"], ["Reception", "office"], ["Store room", "other"], ["Pantry", "kitchen"], ["Toilet", "bathroom"]];
const some = (n: number, what: string) => `${n || "No"} ${what}${n === 1 ? "" : "s"}`;
/** Every typed word has to begin a word of the name. Hindi, English and Hinglish spellings of one thing count as the same. */
const fits = (typed: string, name: string) => { const have = words(name).flatMap((w) => [w.toLowerCase(), concept(w)]); return words(typed).every((w) => { const l = w.toLowerCase(), k = concept(w); return have.some((h) => h.startsWith(l) || h === k); }); };
const Search = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => <div className="relative"><span className="pointer-events-none absolute inset-y-0 left-4 grid place-items-center text-soft"><Icon name="find" size={20} /></span><input type="search" className="field pl-12" value={value} onChange={(e) => onChange(e.target.value)} maxLength={60} aria-label={label} placeholder={label} /></div>;
function AddForm({ field, hint, left, busy, error, onAdd, onClose, children }: { field: string; hint: string; left: string[]; busy: boolean; error: string; onAdd: (name: string) => void; onClose: () => void; children: ReactNode }) {
  const [name, setName] = useState("");
  return <section className="card rise grid gap-3">{children}
    {left.length > 0 && <div className="flex flex-wrap gap-2">{left.map((n) => <button key={n} type="button" className="chip" disabled={busy} onClick={() => onAdd(n)}>{n}</button>)}</div>}
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onAdd(name); }}><input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required aria-label={field} placeholder={hint} /><div className="flex gap-2"><button className="btn btn-main flex-1" disabled={busy}>Add</button><button type="button" className="btn" onClick={onClose}>Cancel</button></div></form>
    {error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
/** The dashboard: search, add and open places. A place shows its name and two numbers, nothing from inside it. */
export function Places({ places }: { places: { id: string; name: string; rooms: number; photos: number }[] }) {
  const router = useRouter(), [find, setFind] = useState(""), [adding, setAdding] = useState(false), { busy, error, run } = useAction(), shown = places.filter((p) => fits(find, p.name));
  const add = (n: string) => run(() => addContainer(n), (r) => { if (r.value) router.push(`/containers/${r.value}`); });
  return <>{places.length > 0 && <Search value={find} onChange={setFind} label="Search your places" />}
    {adding ? <AddForm field="Place name" hint="Any name, like Farmhouse" left={["Home", "Office", "Hostel", "Shop"].filter((n) => !places.some((p) => p.name === n))} busy={busy} error={error} onAdd={add} onClose={() => setAdding(false)}><h2>Add New Place</h2></AddForm>
      : <button className="btn btn-main w-full" onClick={() => setAdding(true)}><Icon name="plus" />Add New Place</button>}
    {!places.length && !adding && <p className="py-6 text-center text-soft">No places yet. Add one, such as Home, Office or Hostel, and then its rooms.</p>}
    {shown.length > 0 && <ul className="grid gap-3">{shown.map((p) => <PlaceCard key={p.id} {...p} />)}</ul>}
    {places.length > 0 && !shown.length && <p role="status" className="py-6 text-center text-soft">No place matches “{find.trim()}”.</p>}</>;
}
function PlaceCard({ id, name, rooms, photos }: { id: string; name: string; rooms: number; photos: number }) {
  const { busy, error, run } = useAction();
  return <Deletable testid="container" name={name} sure={`Delete ${name}? All its rooms and photos will be deleted for good.`} busy={busy} error={error} onYes={() => run(() => removeContainer(id))}>
    <Link href={`/containers/${id}`} className="flex min-w-0 flex-1 items-center gap-3 p-4"><span className="text-cyan"><Icon name="rooms" size={28} /></span><div className="min-w-0"><h2 className="break-words">{name}</h2><p className="text-[15px] text-soft">{some(rooms, "room")}, {some(photos, "photo").toLowerCase()}</p></div></Link></Deletable>;
}
export type Thing = { label: string; also: string; room: string; photo: string };
/** Inside a place: search its rooms and the things in them, add a room, open or delete a room. */
export function Rooms({ container, title, rooms, things }: { container: string; title: string; rooms: { id: string; name: string }[]; things: Thing[] }) {
  const [find, setFind] = useState(""), [adding, setAdding] = useState(false), { busy, error, run } = useAction(), typed = words(find).length > 0;
  const kinds = /office|shop|work|daftar|dukaan/i.test(title) ? WORK : HOUSE, shown = rooms.filter((r) => fits(find, r.name)), found = typed ? things.filter((t) => fits(find, `${t.label} ${t.also}`)) : [];
  return <>{rooms.length > 0 && <Search value={find} onChange={setFind} label="Search rooms or things" />}
    {adding ? <AddForm field="Room name" hint="Any name, like Amit Room" left={kinds.map(([n]) => n).filter((n) => !rooms.some((r) => r.name === n))} busy={busy} error={error} onAdd={(n) => run(() => addSpace(n, kinds.find(([k]) => k === n)?.[1] ?? "other", container), () => setAdding(false))} onClose={() => setAdding(false)}><h2>Add New Room</h2></AddForm>
      : <button className="btn btn-main w-full" onClick={() => setAdding(true)}><Icon name="plus" />Add New Room</button>}
    {!rooms.length && !adding && <p className="py-6 text-center text-soft">No rooms yet. Add one, such as Bedroom, and then its photos.</p>}
    {shown.length > 0 && <section className="grid gap-3"><h2>Rooms</h2><ul className="grid gap-3 sm:grid-cols-2">{shown.map((r) => <RoomCard key={r.id} {...r} container={container} />)}</ul></section>}
    {found.length > 0 && <section className="grid gap-3"><h2>Things</h2><ul className="grid gap-2">{found.slice(0, 20).map((t) => <li key={`${t.photo}${t.label}`}><Link href={`/photos/${t.photo}`} className="card flex justify-between gap-3 py-3"><b className="min-w-0 break-words capitalize">{t.label}</b><span className="text-soft">{t.room}</span></Link></li>)}</ul></section>}
    {rooms.length > 0 && typed && !shown.length && !found.length && <p role="status" className="py-6 text-center text-soft">No room or thing matches “{find.trim()}”.</p>}</>;
}
function RoomCard({ id, name, container }: { id: string; name: string; container: string }) {
  const { busy, error, run } = useAction();
  return <Deletable testid="room" name={name} sure={`Delete ${name}? All its photos will be deleted for good.`} busy={busy} error={error} onYes={() => run(() => removeSpace(id, container))}><Link href={`/spaces/${id}`} className="flex min-w-0 flex-1 items-center gap-3 p-4"><span className="text-cyan"><Icon name="door" /></span><h3 className="min-w-0 break-words text-lg font-bold">{name}</h3></Link></Deletable>;
}
export function ContainerTools({ id, name }: { id: string; name: string }) {
  const [value, setValue] = useState(name), { busy, error, run } = useAction();
  return <section className="card grid gap-4"><h2>Place settings</h2><form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => renameContainer(id, value)); }}><input className="field" value={value} onChange={(e) => setValue(e.target.value)} maxLength={40} required aria-label="New place name" /><button className="btn" disabled={busy || value.trim() === name}>Rename</button></form>
    <Confirm label="Delete place" sure={`This deletes ${name}, all its rooms and all their photos for good.`} busy={busy} onYes={() => run(() => removeContainer(id))} />{error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
