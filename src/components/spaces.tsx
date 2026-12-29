"use client";
import { useState } from "react";
import { addSpace } from "@/app/(app)/actions";
import { useAction } from "./use-action";
const QUICK = [["Bedroom", "bedroom"], ["Kitchen", "kitchen"], ["Office", "office"], ["Car", "car"], ["Living room", "living"], ["Study room", "study"]];
export function AddSpace({ have }: { have: string[] }) {
  const [name, setName] = useState(""), { busy, error, run } = useAction(), left = QUICK.filter(([n]) => !have.includes(n));
  return <section className="card grid gap-3"><h2>Add a space</h2>
    {left.length > 0 && <div className="flex flex-wrap gap-2">{left.map(([n, k]) => <button key={n} className="chip" disabled={busy} onClick={() => run(() => addSpace(n, k))}>{n}</button>)}</div>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => addSpace(name, "other"), () => setName("")); }}><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required aria-label="Space name" placeholder="Another place, like Store room" /><button className="btn btn-main" disabled={busy}>Add</button></form>
    {error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
