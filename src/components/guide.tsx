"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Step } from "@/lib/navigation";
import type { Lang, LangSetting } from "@/lib/types";
import { parseIntent } from "@/lib/words";
import { BoxedPhoto } from "./boxed-photo";
import { Icon } from "./icons";
import { speak, useVoice } from "./voice";

type Photo = { url: string | null; width: number; height: number };
export function Guide({ id, title, seen, steps, photo, lang, setting, rooms, from, older }: { id: string; title: string; seen: string; steps: Step[]; photo: Photo; lang: Lang; setting: LangSetting; rooms: { id: string; name: string }[]; from: string | null; older: { id: string; text: string }[] }) {
  const router = useRouter(), [i, setI] = useState(0), [mode, setMode] = useState<"guide" | "found" | "missing">("guide"), step = steps[Math.min(i, steps.length - 1)], last = i >= steps.length - 1;
  useEffect(() => { if (mode === "guide") speak(step.speech, lang); }, [step, lang, mode]);
  const found = useCallback(() => { setMode("found"); navigator.vibrate?.([40, 60, 90]); speak(lang === "en" ? "Great! Glad you found it." : "बहुत बढ़िया! आपकी चीज़ मिल गई।", lang); }, [lang]);
  const [heard, setHeard] = useState("");
  const { orb, supported, listening, opening, interim, error: micError, start, stop } = useVoice(setting, (t) => {
    const x = parseIntent(t).type; setHeard("");
    if (x === "next") { if (!last) setI(i + 1); } else if (x === "repeat") speak(step.speech, lang); else if (x === "found") found(); else if (x === "not_there") setMode("missing"); else setHeard(`I heard “${t}”. Say aage, phir se or mil gaya.`);
  });
  if (mode === "found") return <div className="grid min-h-[80dvh] content-center justify-items-center gap-6 text-center"><img src="/brand/loading.svg" alt="" width={190} height={190} /><h1 className="text-4xl">Mil gaya!</h1><p className="text-soft">Put it in a new place? Take a photo there so Blifark knows.</p><div className="flex gap-2"><Link className="btn btn-main" href="/home">Done</Link><Link className="btn" href="/spaces">Take a photo</Link></div></div>;
  if (mode === "missing") return <div className="grid gap-4"><h1>Not there? Let’s try elsewhere</h1>{older.length ? <><p className="text-soft">It was also seen here before:</p><ul className="grid gap-2">{older.map((o) => <li key={o.id}><Link className="card block" href={`/guide/${o.id}?lang=${lang}`}>{o.text}</Link></li>)}</ul></> : <p className="text-soft">There is no older place for it. A new photo of the room will help.</p>}
    <Link className="btn btn-main" href="/spaces"><Icon name="camera" />Take a new photo</Link><Link className="btn" href={`/live/${id}?lang=${lang}`}>Look around with the camera</Link><button className="btn" onClick={() => setMode("guide")}>Back to the steps</button></div>;
  return <div className="grid gap-4"><div className="flex items-center gap-2"><Link href="/home" aria-label="Close" className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><div><h1 className="capitalize">{title}</h1><p className="text-[15px] text-soft">Last seen {seen}</p></div></div>
    {i === 0 && rooms.length > 0 && <label className="flex items-center gap-3">I am in<select className="field" value={from ?? ""} onChange={(e) => router.replace(`/guide/${id}?lang=${lang}${e.target.value ? `&from=${e.target.value}` : ""}`)}><option value="">Not sure</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    <ol className="flex gap-1.5" aria-label={`Step ${i + 1} of ${steps.length}`}>{steps.map((_, n) => <li key={n} className={`h-1.5 flex-1 rounded-full ${n <= i ? "bg-cyan" : "bg-line"}`} />)}</ol>
    {step.kind === "path" ? <div className="card grid aspect-[4/3] place-items-center p-8 text-cyan"><svg viewBox="0 0 24 24" width="120" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21V4M5 11l7-7 7 7" /></svg></div>
      : <BoxedPhoto key={i} {...photo} box={step.box} alt={step.text} />}
    <p aria-live="polite" data-testid="step" className="card text-xl">{step.text}</p>{step.kind === "spot" && <p className="text-[15px] text-soft">Left and right are as seen in the photo.</p>}
    {(heard || micError) && <p role="alert" className="text-soft">{heard || micError}</p>}
    <div className="grid grid-cols-2 gap-2">{last ? <button className="btn btn-main" onClick={found}>Mil gaya</button> : <button className="btn btn-main" onClick={() => setI(i + 1)}>Aage</button>}<button className="btn" onClick={() => speak(step.speech, lang)}>Phir se</button>
      <button className="btn" onClick={() => setMode("missing")}>Not there</button><Link className="btn" href={`/live/${id}?lang=${lang}`}>Live look</Link>{i > 0 && <button className="btn" onClick={() => setI(i - 1)}>Previous step</button>}
      {supported && <button ref={orb} className={`btn ${i > 0 ? "" : "col-span-2"}`} onClick={listening ? stop : start}><Icon name={listening ? "stop" : "mic"} />{listening ? interim || (opening ? "Starting…" : "Listening…") : "Say it"}</button>}</div></div>;
}
