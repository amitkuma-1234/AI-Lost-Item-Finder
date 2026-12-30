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

const SAY = {
  en: { seen: "Last seen", next: "Next", back: "Previous step", again: "Say again", found: "Found it", missing: "Not there", live: "Live look", talk: "Say it", listening: "Listening…", heard: "Say next, again or found it.", title: "Found it!", great: "Great! Glad you found it.", put: "Put it in a new place? Take a photo there so Blifark knows.", done: "Done", photo: "Take a photo", note: "Left and right are as seen in the photo." },
  hi: { seen: "आख़िरी बार", next: "आगे", back: "पिछला कदम", again: "फिर से बोलो", found: "मिल गया", missing: "वहां नहीं है", live: "लाइव कैमरा", talk: "बोलिए", listening: "सुन रहा हूं…", heard: "आगे, फिर से या मिल गया बोलिए।", title: "मिल गया!", great: "बहुत बढ़िया! आपकी चीज़ मिल गई।", put: "नई जगह रख रहे हैं? वहां की एक फ़ोटो ले लीजिए।", done: "ठीक है", photo: "फ़ोटो लीजिए", note: "बाएं और दाएं वैसे हैं जैसे फ़ोटो में दिखते हैं।" },
  hinglish: { seen: "Aakhri baar", next: "Aage", back: "Pichhla step", again: "Phir se", found: "Mil gaya", missing: "Wahan nahi hai", live: "Live look", talk: "Boliye", listening: "Sun raha hoon…", heard: "Aage, phir se ya mil gaya boliye.", title: "Mil gaya!", great: "Bahut badhiya! Aapki cheez mil gayi.", put: "Nayi jagah rakh rahe hain? Wahan ki ek photo le lijiye.", done: "Theek hai", photo: "Photo lijiye", note: "Left aur right waise hain jaise photo mein dikhte hain." },
} satisfies Record<Lang, Record<string, string>>;
type Photo = { url: string | null; width: number; height: number };
export function Guide({ id, title, seen, steps, photo, lang, setting, rooms, from, older }: { id: string; title: string; seen: string; steps: Step[]; photo: Photo; lang: Lang; setting: LangSetting; rooms: { id: string; name: string }[]; from: string | null; older: { id: string; text: string }[] }) {
  const router = useRouter(), t = SAY[lang], [i, setI] = useState(0), [mode, setMode] = useState<"guide" | "found" | "missing">("guide"), step = steps[Math.min(i, steps.length - 1)], last = i >= steps.length - 1;
  useEffect(() => { if (mode === "guide") speak(step.speech, lang); }, [step, lang, mode]);
  const found = useCallback(() => { setMode("found"); navigator.vibrate?.([40, 60, 90]); speak(SAY[lang === "en" ? "en" : "hi"].great, lang); }, [lang]);
  const [heard, setHeard] = useState("");
  const { orb, supported, listening, opening, interim, error: micError, start, stop } = useVoice(setting, (said) => {
    const x = parseIntent(said).type; setHeard("");
    if (x === "next") { if (!last) setI(i + 1); } else if (x === "repeat") speak(step.speech, lang); else if (x === "found") found(); else if (x === "not_there") setMode("missing"); else setHeard(`“${said}”. ${t.heard}`);
  });
  if (mode === "found") return <div className="grid min-h-[80dvh] content-center justify-items-center gap-6 text-center"><img src="/brand/loading.svg" alt="" width={190} height={190} /><h1 className="text-4xl">{t.title}</h1><p className="text-soft">{t.put}</p><div className="flex gap-2"><Link className="btn btn-main" href="/home">{t.done}</Link><Link className="btn" href="/spaces">{t.photo}</Link></div></div>;
  if (mode === "missing") return <div className="grid gap-4"><h1>Not there? Let’s try elsewhere</h1>{older.length ? <><p className="text-soft">It was also seen here before:</p><ul className="grid gap-2">{older.map((o) => <li key={o.id}><Link className="card block" href={`/guide/${o.id}?lang=${lang}`}>{o.text}</Link></li>)}</ul></> : <p className="text-soft">There is no older place for it. A new photo of the room will help.</p>}
    <Link className="btn btn-main" href="/spaces"><Icon name="camera" />Take a new photo</Link><Link className="btn" href={`/live/${id}?lang=${lang}`}>Look around with the camera</Link><button className="btn" onClick={() => setMode("guide")}>Back to the steps</button></div>;
  return <div className="grid gap-4"><div className="flex items-center gap-2"><Link href="/home" aria-label="Close" className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><div><h1 className="capitalize">{title}</h1><p className="text-[15px] text-soft">{t.seen} {seen}</p></div></div>
    {i === 0 && rooms.length > 0 && <label className="flex items-center gap-3">I am in<select className="field" value={from ?? ""} onChange={(e) => router.replace(`/guide/${id}?lang=${lang}${e.target.value ? `&from=${e.target.value}` : ""}`)}><option value="">Not sure</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
    <ol className="flex gap-1.5" aria-label={`Step ${i + 1} of ${steps.length}`}>{steps.map((_, n) => <li key={n} className={`h-1.5 flex-1 rounded-full ${n <= i ? "bg-cyan" : "bg-line"}`} />)}</ol>
    {step.kind === "path" ? <div className="card grid aspect-[4/3] place-items-center p-8 text-cyan"><svg viewBox="0 0 24 24" width="120" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21V4M5 11l7-7 7 7" /></svg></div>
      : <BoxedPhoto key={i} {...photo} box={step.box} alt={step.text} />}
    <p aria-live="polite" data-testid="step" className="card text-xl">{step.text}</p>{step.kind === "spot" && <p className="text-[15px] text-soft">{t.note}</p>}
    {(heard || micError) && <p role="alert" className="text-soft">{heard || micError}</p>}
    <div className="grid grid-cols-2 gap-2">{last ? <button className="btn btn-main" onClick={found}>{t.found}</button> : <button className="btn btn-main" onClick={() => setI(i + 1)}>{t.next}</button>}<button className="btn" onClick={() => speak(step.speech, lang)}>{t.again}</button>
      <button className="btn" onClick={() => setMode("missing")}>{t.missing}</button><Link className="btn" href={`/live/${id}?lang=${lang}`}>{t.live}</Link>{i > 0 && <button className="btn" onClick={() => setI(i - 1)}>{t.back}</button>}
      {supported && <button ref={orb} className={`btn ${i > 0 ? "" : "col-span-2"}`} onClick={listening ? stop : start}><Icon name={listening ? "stop" : "mic"} />{listening ? interim || (opening ? "…" : t.listening) : t.talk}</button>}</div></div>;
}
