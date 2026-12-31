"use client";
import { useState, useSyncExternalStore } from "react";
import { saveProfile } from "@/app/(app)/actions";
import { useAction } from "./use-action";
const LANGS = [["auto", "Match how I speak"], ["hinglish", "Hindi (English letters)"], ["en", "English"]];
const watch = (f: () => void) => { const o = new MutationObserver(f); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] }); return () => o.disconnect(); };
export function Settings({ name: n, lang: l }: { name: string; lang: string }) {
  const [name, setName] = useState(n), [lang, setLang] = useState(l === "hi" ? "hinglish" : l), [saved, setSaved] = useState(false), { busy, error, run } = useAction(), light = useSyncExternalStore(watch, () => document.documentElement.dataset.theme === "light", () => false);
  const theme = (v: "light" | "dark") => { if (v === "light") document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme; try { localStorage.setItem("theme", v); } catch { /* private mode */ } };
  return <><form className="card grid gap-4" onSubmit={(e) => { e.preventDefault(); setSaved(false); run(() => saveProfile(name, lang), () => setSaved(true)); }}><label className="grid gap-1">Your name<input className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
      <fieldset className="grid gap-2"><legend className="mb-1">Answers in</legend><div className="flex flex-wrap gap-2">{LANGS.map(([v, t]) => <button type="button" key={v} className="chip" aria-pressed={lang === v} onClick={() => setLang(v)}>{t}</button>)}</div></fieldset><button className="btn btn-main" disabled={busy}>Save</button>{saved && <p role="status" className="text-cyan">Saved.</p>}{error && <p role="alert" className="text-bad">{error}</p>}</form>
    <section className="card grid gap-2"><h2>Look</h2><div className="flex gap-2"><button className="chip" aria-pressed={!light} onClick={() => theme("dark")}>Dark</button><button className="chip" aria-pressed={light} onClick={() => theme("light")}>Light</button></div></section></>;
}
export function DeleteAccount({ email }: { email: string }) {
  const [typed, setTyped] = useState(""), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function go() { setBusy(true); setError(""); try { const r = await fetch("/api/account", { method: "DELETE" }); if (!r.ok) throw new Error((await r.json()).error); location.replace("/"); } catch (e) { setError(e instanceof TypeError ? "No connection. Nothing was deleted." : (e as Error).message); setBusy(false); } }
  return <section className="card grid gap-3"><h2>Delete account</h2><p className="text-soft">Deletes your login, photos, places, names and history for good. People you shared with lose access too.</p>
    {open ? <><label className="grid gap-1">Type {email} to confirm<input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" /></label><div className="flex gap-2"><button className="btn border-bad text-bad" disabled={busy || typed.trim().toLowerCase() !== email.toLowerCase()} onClick={go}>{busy ? "Deleting…" : "Delete everything"}</button><button className="btn" onClick={() => setOpen(false)}>Cancel</button></div></> : <button className="btn text-bad" onClick={() => setOpen(true)}>Delete my account</button>}{error && <p role="alert" className="text-bad">{error}</p>}</section>;
}
