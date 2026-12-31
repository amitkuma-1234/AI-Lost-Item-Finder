"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setItemName } from "@/app/(app)/actions";
import { analyze, said as why, seek } from "@/lib/check";
import { roman } from "@/lib/roman";
import type { LangSetting, Match, Written } from "@/lib/types";
import { written } from "@/lib/words";
import { BoxedPhoto } from "./boxed-photo";
import { Icon } from "./icons";
import { useAction } from "./use-action";
import { speak, useVoice } from "./voice";

type Reply = { intent: string; lang: Written; answer: string; speech: string; matches: Match[]; query: string[]; rooms: string[] | null; older?: number; unchecked?: string[]; seek?: { text: string; photos: string[] }; go?: string; repeat?: boolean; renamed?: { id: string; name: string }; error?: string };
type Turn = { me: string; reply: Reply | null };

/** `inside` fixes the search to one place. Otherwise the user picks one of `places`, or all of them. */
export function Finder({ name, setting, examples, places, inside }: { name?: string; setting: LangSetting; examples: string[]; places: { id: string; name: string }[]; inside?: { id: string; name: string } }) {
  const router = useRouter(), [turn, setTurn] = useState<Turn | null>(null), [matches, setMatches] = useState<Match[]>([]), [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [query, setQuery] = useState<string[]>([]), [seen, setSeen] = useState<string[]>([]);
  const [lang, setLang] = useState<Written>(setting === "auto" ? "en" : written(setting)), [picked, setPicked] = useState<string | null>(null), rooms = useRef<string[] | null>(null), container = inside?.id ?? picked, last = useRef<Reply | null>(null), results = useRef<HTMLDivElement>(null);
  const [checking, setChecking] = useState<{ done: number; all: number } | null>(null), [stuck, setStuck] = useState(""), tried = useRef(new Set<string>()), search = useRef(0), [relook, setRelook] = useState<{ done: number; all: number } | null>(null), open = useRef<string | null>(null), gone = useRef(false), working = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);

  const send = async (said: string, more: object = {}) => {
    const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: said.slice(0, 300), setting, lang, container, context: { rooms: rooms.current, query, shown: seen.slice(-30), selected }, ...more }) });
    const r = (await res.json()) as Reply; if (!res.ok) throw new Error(r.error); return r;
  };
  /** The photo is already being checked, for example by the page that uploaded it, so wait until that has ended. */
  const wait = async (said: string, id: string) => { for (let i = 0; i < 50 && !gone.current; i++) { await new Promise((ok) => setTimeout(ok, 3000)); const r = await send(said, { quick: true }).catch(() => null); if (r && !r.unchecked?.includes(id)) return; } };
  /** Photos that were never checked are checked now, and the question is asked again until the thing turns up. */
  async function check(said: string, ids: string[]) {
    open.current = said; if (working.current) return;
    working.current = true; setStuck(""); let done = 0, problem = "";
    const again = async (quick: boolean) => { const q = open.current; if (!q || gone.current) return; const r = await send(q, { quick }).catch(() => null); if (r && open.current === q && !gone.current && (r.matches.length || !quick)) { open.current = null; show(q, r, false); } };
    setChecking({ done, all: ids.length });
    for (const id of ids) {
      if (gone.current) return;
      tried.current.add(id);
      try { await analyze(id).catch((e) => { if (e.status !== 409) throw e; return wait(said, id); }); await again(true); } catch (e) { problem = why(e); if ([401, 429].includes((e as { status?: number }).status ?? 0)) break; }
      setChecking({ done: ++done, all: ids.length });
    }
    await again(false); working.current = false; setChecking(null); setStuck(problem);
  }
  /** Not found: the newest photos are looked at once more, closely, for this one thing. A new question ends the search. */
  async function lookAgain(said: string, { text, photos }: NonNullable<Reply["seek"]>) {
    const run = ++search.current, now = () => run === search.current && !gone.current, ids = photos.filter((id) => !tried.current.has(`${text}:${id}`)); let done = 0;
    if (!ids.length) return;
    setRelook({ done, all: ids.length });
    try {
      for (const id of ids) {
        const found = await seek(id, text); tried.current.add(`${text}:${id}`); if (!now()) return; // a look that failed may be tried again
        if (found) { const r = await send(said, { quick: true }); if (!now()) return; if (r.matches.length) { setRelook(null); show(said, r, false); return; } }
        setRelook({ done: ++done, all: ids.length });
      }
    } catch (e) { if (now()) { setRelook(null); setStuck(why(e)); } }
  }
  function show(said: string, r: Reply, start = true) {
    setTurn({ me: said, reply: r }); setQuery(r.query); rooms.current = r.rooms; last.current = r; speak(r.speech, r.lang);
    if (r.renamed) { const { id, name } = r.renamed; setMatches((m) => m.map((x) => (x.detection.id === id ? { ...x, itemName: name } : x))); return; }
    const follow = r.intent === "more" || r.intent === "not_there";
    if (r.matches.length || !follow) { setMatches(r.matches); setSelected(r.matches.length === 1 ? r.matches[0].detection.id : null); }
    setSeen((s) => [...(follow ? s : []), ...r.matches.map((m) => m.detection.id)]);
    if (r.matches.length) { navigator.vibrate?.(35); requestAnimationFrame(() => results.current?.scrollIntoView({ behavior: "smooth", block: "start" })); }
    const fresh = (r.unchecked ?? []).filter((id) => !tried.current.has(id)); // once per photo, so a photo that fails cannot loop
    if (start && r.unchecked && (fresh.length || working.current)) void check(said, fresh);
    if (start && r.seek) void lookAgain(said, r.seek);
  }

  async function ask(said: string) {
    if (busy) return;
    setBusy(true); setError(""); setStuck(""); setText(""); open.current = null; search.current++; setRelook(null); setTurn({ me: said, reply: null });
    try {
      const r = await send(said);
      setLang(r.lang);
      if (r.go) { router.push(r.go); return; }
      if (r.repeat) { if (last.current) { setTurn({ me: said, reply: last.current }); speak(last.current.speech, last.current.lang); } return; }
      show(said, r);
    } catch (e) { setTurn(null); setText(said); setError((e instanceof Error && !(e instanceof TypeError) && e.message) || "No connection. Check your internet and try again."); }
    finally { setBusy(false); }
  }
  const { orb, supported, listening, opening, interim, error: micError, start, stop } = useVoice(setting, ask);
  const status = busy ? "Looking through your photos…" : listening ? roman(interim) || (opening ? "Starting the microphone. Allow it if your browser asks." : "Listening…") : supported ? "Tap and ask" : "Type your question below";

  return <div className="grid gap-6">
    {inside ? <h2 className="text-center">Find something in {inside.name}</h2> : <h1 className="text-center">{name ? `${name}, what did you lose?` : "What did you lose?"}</h1>}
    {!inside && places.length > 1 && <div role="group" aria-label="Where to look" className="flex flex-wrap justify-center gap-2">{[{ id: null, name: "Everywhere" }, ...places].map((p) => <button key={p.id ?? "all"} className="chip" aria-pressed={picked === p.id} onClick={() => setPicked(p.id)}>{p.name}</button>)}</div>}
    <div className={`grid place-items-center gap-9 ${inside ? "py-4" : "py-7"}`}>
      <button ref={orb} type="button" className={`orb text-white ${inside ? "small" : ""} ${busy ? "busy" : listening ? "" : "idle"}`} disabled={busy || !supported} onClick={listening ? stop : start} aria-label={listening ? "Stop listening" : "Ask by voice"}><Icon name={listening ? "stop" : busy ? "find" : "mic"} size={inside ? 40 : 54} /></button>
      <p aria-live="polite" className="min-h-7 text-center text-lg">{status}</p>
    </div>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void ask(text.trim()); }}>
      <input className="field" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} aria-label="Your question" placeholder="Meri car ki key kahan hai?" enterKeyHint="search" /><button className="btn btn-main px-4" disabled={busy || !text.trim()} aria-label="Ask"><Icon name="send" /></button>
    </form>
    {(error || micError) && <p role="alert" className="text-center text-bad">{error || micError}</p>}
    {!turn && examples.length > 0 && <div className="flex flex-wrap justify-center gap-2">{examples.map((x) => <button key={x} className="chip" onClick={() => ask(x)}>{x}</button>)}</div>}
    <div ref={results} className="grid scroll-mt-4 gap-4">
      {turn && <div className="grid gap-2"><p className="ml-auto max-w-[85%] rounded-3xl rounded-br-md bg-[#0b62e0] px-4 py-2 text-white">{roman(turn.me)}</p>
        {turn.reply && <div aria-live="polite" data-testid="answer" className="card rise max-w-[92%] rounded-bl-md text-lg">{turn.reply.answer}</div>}</div>}
      {matches.map((m, i) => <MatchCard key={m.detection.id} m={m} lang={lang} first={i === 0} only={matches.length === 1 && turn?.reply?.answer === m.answer} selected={selected === m.detection.id} onSelect={() => setSelected(m.detection.id)} onNamed={(n) => setMatches((l) => l.map((x) => (x.detection.id === m.detection.id ? { ...x, itemName: n } : x)))} />)}
      {matches.length > 0 && <button className="btn" disabled={busy} onClick={() => ask("wahan nahi hai")}>It is not there. Show older places</button>}
      {checking && <div className="card relative grid gap-3 overflow-hidden" role="status"><p>Checking {checking.all === 1 ? "that photo" : `photo ${Math.min(checking.done + 1, checking.all)} of ${checking.all}`} now. Keep this page open.</p><div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full origin-left bg-cyan transition-transform" style={{ transform: `scaleX(${checking.done / checking.all})` }} /></div><span className="sweep" /></div>}
      {relook && <div className="card relative overflow-hidden" role="status"><p>{relook.done < relook.all ? `Looking again, more closely, at photo ${relook.done + 1} of ${relook.all}…` : `I looked again closely at ${relook.all === 1 ? "the newest photo" : `the ${relook.all} newest photos`} and still can’t see it.`}</p>{relook.done < relook.all && <span className="sweep" />}</div>}
      {stuck && !matches.length && <div className="grid gap-2"><p role="alert" className="text-center text-bad">{stuck}</p>{turn?.reply?.unchecked && <button className="btn" onClick={() => { if (turn?.reply?.unchecked) void check(turn.me, turn.reply.unchecked); }}>Check the photos again</button>}</div>}
      {turn?.reply && !matches.length && !checking && turn.reply.intent === "find" && <Link className="btn btn-main" href={container ? `/containers/${container}` : "/spaces"}><Icon name="camera" />Add a new photo</Link>}
    </div>
  </div>;
}

function MatchCard({ m, lang, first, only, selected, onSelect, onNamed }: { m: Match; lang: Written; first: boolean; only: boolean; selected: boolean; onSelect: () => void; onNamed: (n: string) => void }) {
  const [naming, setNaming] = useState(false), [value, setValue] = useState(m.itemName ?? ""), { busy, error, run } = useAction(), d = m.detection;
  return <article className={`card rise grid gap-3 ${selected ? "border-cyan" : ""}`} data-testid="match">
    <button type="button" onClick={onSelect} aria-pressed={selected} aria-label={`Select ${m.itemName ?? d.label} in ${m.space}`} className="block w-full cursor-pointer text-left"><BoxedPhoto url={m.photo.url} width={m.photo.width} height={m.photo.height} box={d} alt={`${d.label} in ${m.space}`} zoom={first || selected} /></button>
    <div><h2 className="capitalize">{roman(m.itemName ?? d.label)}</h2>{!only && <p className="text-soft">{m.answer}</p>}{d.confidence < 0.6 && <p className="text-[15px] text-violet">The AI is not very sure about this one.</p>}</div>
    <div className="flex flex-wrap gap-2"><Link className="btn btn-main flex-1 whitespace-nowrap" href={`/guide/${d.id}?lang=${lang}`}>Take me there</Link><Link className="btn" href={`/live/${d.id}?lang=${lang}`}>Live look</Link><button className="btn" onClick={() => { onSelect(); setNaming(!naming); }} aria-expanded={naming}>{m.itemName ? "Rename" : "Name it"}</button></div>
    {naming && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => setItemName(d.id, value), () => { onNamed(value.trim()); setNaming(false); }); }}><input className="field" autoFocus value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} required aria-label="Name for this item" placeholder="My car key" /><button className="btn" disabled={busy}>Save</button></form>}
    {error && <p role="alert" className="text-bad">{error}</p>}
  </article>;
}
