"use client";
/* eslint-disable @next/next/no-img-element -- signed, private, short-lived URLs must not go through a shared image cache */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Step } from "@/lib/navigation";
import type { Box, Lang, LangSetting } from "@/lib/types";
import { parseIntent } from "@/lib/words";
import { Icon } from "./icons";
import { Rings } from "./rings";
import { startWhir, type Whir } from "./sound";
import { usePref } from "./use-pref";
import { speak, useVoice } from "./voice";

type Photo = { url: string | null; width: number; height: number };
const SAY = {
  en: { next: "Next", back: "Previous step", again: "Say again", replay: "Play again", found: "Found it", missing: "Not there", live: "Live look", place: "Place", seen: "Last seen", sure: "AI is sure", talk: "Say it", great: "Great! Glad you found it.", greatTitle: "Found it!", put: "Put it in a new place? Take a photo there so Blifark knows.", done: "Done", photo: "Take a photo", note: "Left and right are as seen in the photo.", heard: "Say next, again or found it.", listening: "Listening…", broken: "This photo could not be loaded. Refresh to try again.", close: "Close", inPhoto: "In this photo", sound: "Sound", motion: "Motion", target: "Target", spot: "In the photo", across: "across", down: "down" },
  hi: { next: "आगे", back: "पिछला कदम", again: "फिर से बोलो", replay: "फिर से दिखाओ", found: "मिल गया", missing: "वहां नहीं है", live: "लाइव कैमरा", place: "जगह", seen: "आख़िरी बार", sure: "AI को भरोसा", talk: "बोलिए", great: "बहुत बढ़िया! आपकी चीज़ मिल गई।", greatTitle: "मिल गया!", put: "नई जगह रख रहे हैं? वहां की एक फ़ोटो ले लीजिए।", done: "ठीक है", photo: "फ़ोटो लीजिए", note: "बाएं और दाएं वैसे हैं जैसे फ़ोटो में दिखते हैं।", heard: "आगे, फिर से या मिल गया बोलिए।", listening: "सुन रहा हूं…", broken: "यह फ़ोटो नहीं खुली। पेज दोबारा खोलिए।", close: "बंद करें", inPhoto: "इस फ़ोटो में", sound: "आवाज़", motion: "एनिमेशन", target: "निशाना", spot: "फ़ोटो में", across: "बाएं से", down: "ऊपर से" },
  hinglish: { next: "Aage", back: "Pichhla step", again: "Phir se", replay: "Phir se dikhao", found: "Mil gaya", missing: "Wahan nahi hai", live: "Live look", place: "Jagah", seen: "Aakhri baar", sure: "AI ko bharosa", talk: "Boliye", great: "Bahut badhiya! Aapki cheez mil gayi.", greatTitle: "Mil gaya!", put: "Nayi jagah rakh rahe hain? Wahan ki ek photo le lijiye.", done: "Theek hai", photo: "Photo lijiye", note: "Left aur right waise hain jaise photo mein dikhte hain.", heard: "Aage, phir se ya mil gaya boliye.", listening: "Sun raha hoon…", broken: "Yeh photo nahi khuli. Page dobara kholiye.", close: "Band karein", inPhoto: "Is photo mein", sound: "Awaaz", motion: "Animation", target: "Nishana", spot: "Photo mein", across: "left se", down: "upar se" },
} satisfies Record<Lang, Record<string, string>>;

export type GuideProps = { id: string; title: string; place: string; seen: string; sure: number | null; steps: Step[]; photo: Photo; lang: Lang; setting: LangSetting; rooms?: { id: string; name: string }[]; from?: string | null; older?: { id: string; text: string }[];
  /** Set when the guide lies over the search page instead of being a page itself. */
  onClose?: () => void; onMissing?: () => void };

/** Shows and says where a thing is, step by step. It plays by itself, except on the way through other rooms, which takes as long as the user walks. */
export function Guide({ id, title, place, seen, sure, steps, photo, lang, setting, rooms = [], from = null, older = [], onClose, onMissing }: GuideProps) {
  const router = useRouter(), t = SAY[lang], [i, setI] = useState(0), [auto, setAuto] = useState(true), [round, setRound] = useState(0), [mode, setMode] = useState<"guide" | "found" | "missing">("guide"), [heard, setHeard] = useState("");
  const step = steps[Math.min(i, steps.length - 1)], last = i >= steps.length - 1;
  const [motion, setMotion] = usePref("motion"), [sound, setSound] = usePref("sound"), whir = useRef<Whir | null>(null);
  const [hop, setHop] = useState({ at: "", n: 0 }), here = `${i}-${round}`, n = hop.at === here ? hop.n : 0, end = steps[steps.length - 1], things = steps.find((s) => s.kind === "scan")?.near ?? end.near; // n: the thing the cursor is on while it checks the photo
  const found = useCallback(() => { setMode("found"); navigator.vibrate?.([40, 60, 90]); speak(SAY[lang === "en" ? "en" : "hi"].great, lang); }, [lang]);
  const missing = () => { speechSynthesis?.cancel(); if (onMissing) onMissing(); else setMode("missing"); };
  const go = (n: number) => { setAuto(false); setI(n); };
  const { orb, supported, listening, opening, interim, error: micError, start, stop } = useVoice(setting, (said) => {
    const x = parseIntent(said).type; setHeard("");
    if (x === "next") { if (!last) go(i + 1); } else if (x === "repeat") setRound((r) => r + 1); else if (x === "found") found(); else if (x === "not_there") missing(); else setHeard(`“${said}”. ${t.heard}`);
  });
  const hum = sound && mode === "guide" && !listening; // never while the microphone is open
  useEffect(() => { if (!hum) return; const w = startWhir(); whir.current = w; if (speechSynthesis?.speaking) w?.quiet(true); return () => { w?.stop(); whir.current = null; }; }, [hum]);
  useEffect(() => { if (step.kind !== "scan" || mode !== "guide") return; const t = setInterval(() => setHop((h) => ({ at: here, n: h.at === here ? Math.min(h.n + 1, step.near.length - 1) : 1 })), 1300); return () => clearInterval(t); }, [step, here, mode]);
  useEffect(() => { whir.current?.move(); if (step.kind === "spot") whir.current?.lock(); }, [step, n, round, hum]);
  useEffect(() => {
    if (mode !== "guide" || listening) return;
    let off = false, timer = 0;
    const next = (ms: number) => { if (off || !auto || last || step.kind === "path") return; clearTimeout(timer); timer = window.setTimeout(() => setI((n) => n + 1), ms); };
    // The next step waits for the voice. Browsers without one get the time it takes to read.
    const spoken = speak(step.speech, lang, () => { if (off) return; whir.current?.quiet(false); next(700); }); whir.current?.quiet(spoken); next(spoken ? 2500 + step.text.length * 130 : 1500 + step.text.length * 45);
    if (step.kind === "spot") navigator.vibrate?.(35);
    return () => { off = true; clearTimeout(timer); };
  }, [step, lang, mode, auto, last, round, listening]);
  useEffect(() => () => { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }, []);

  const shut = onClose ? <button type="button" aria-label={t.close} onClick={onClose} className="grid size-11 flex-none cursor-pointer place-items-center"><Icon name="back" /></button> : <Link href="/home" aria-label={t.close} className="grid size-11 flex-none place-items-center"><Icon name="back" /></Link>;
  const flip = (name: "sound" | "motion", on: boolean, set: (v: boolean) => void) => <button type="button" aria-pressed={on} aria-label={t[name]} title={t[name]} onClick={() => set(!on)} className={`hud-flip ${on ? "on" : ""}`}><Icon name={name === "motion" ? "turn" : on ? "sound" : "mute"} size={20} /></button>;
  return <div className={`hud ${motion ? "" : "still"}`} lang={lang === "hi" ? "hi" : undefined}><div className="hud-back"><Rings /></div><div className="relative mx-auto flex min-h-full w-full max-w-7xl flex-col gap-4 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))]">
    {mode === "found" ? <div className="grid flex-1 content-center justify-items-center gap-6 text-center"><div className="relative grid size-48 place-items-center"><Rings className="absolute inset-0" /><img src="/brand/loading.svg" alt="" width={104} height={104} /></div><h1 className="text-4xl">{t.greatTitle}</h1><p className="text-soft">{t.put}</p><div className="flex gap-2">{onClose ? <button className="btn btn-main" onClick={onClose}>{t.done}</button> : <Link className="btn btn-main" href="/home">{t.done}</Link>}<Link className="btn" href="/spaces">{t.photo}</Link></div></div>
    : mode === "missing" ? <div className="mx-auto grid w-full max-w-xl flex-1 content-center gap-4"><h1>Not there? Let’s try elsewhere</h1>{older.length ? <><p className="text-soft">It was also seen here before:</p><ul className="grid gap-2">{older.map((o) => <li key={o.id}><Link className="card block" href={`/guide/${o.id}?lang=${lang}`}>{o.text}</Link></li>)}</ul></> : <p className="text-soft">There is no older place for it. A new photo of the room will help.</p>}
      <Link className="btn btn-main" href="/spaces"><Icon name="camera" />Take a new photo</Link><Link className="btn" href={`/live/${id}?lang=${lang}`}>Look around with the camera</Link><button className="btn" onClick={() => setMode("guide")}>Back to the steps</button></div>
    : <>
      <div className="flex items-center gap-2"><div className="-ml-2">{shut}</div><h1 className="min-w-0 flex-1 break-words capitalize">{title}</h1>{flip("motion", motion, setMotion)}{flip("sound", sound, setSound)}<div className="relative size-12 flex-none"><Rings className="absolute inset-0" /><span className="hud-core" /></div></div>
      {rooms.length > 0 && <label className="flex items-center gap-3">I am in<select className="field" value={from ?? ""} onChange={(e) => router.replace(`/guide/${id}?lang=${lang}${e.target.value ? `&from=${e.target.value}` : ""}`)}><option value="">Not sure</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>}
      <div className="grid flex-1 content-center items-center gap-x-8 gap-y-4 lg:grid-cols-[13rem_minmax(0,1fr)_13rem]">
        {things.length > 0 ? <section className="hud-panel hidden lg:block"><h2>{t.inPhoto}</h2><ul className="mt-3 grid gap-3">{[...things, { label: title, box: end.box!, sure }].map((x, k) => { const me = k === things.length, on = me ? step.kind === "spot" || step.kind === "look" : step.kind === "scan" ? k === n : step.kind === "spot" && end.near.some((y) => y.label === x.label); return <li key={k} className={`hud-row ${on ? "on" : ""} ${me ? "me" : ""}`}><span className="flex justify-between gap-2"><span className="break-words capitalize">{x.label}</span>{x.sure !== null && <span>{Math.round(x.sure * 100)}%</span>}</span><span className="hud-bar"><span style={{ transform: `scaleX(${x.sure ?? 1})` }} /></span></li>; })}</ul></section> : <span className="hidden lg:block" />}
        <div className="grid min-w-0 gap-4"><Stage photo={photo} step={step} hop={n} title={title} place={place} broken={t.broken} />
          <ol className="mx-auto flex w-full max-w-xl gap-1.5" aria-label={`${i + 1} / ${steps.length}`}>{steps.map((_, k) => <li key={k} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-cyan" : "bg-line"}`} />)}</ol>
          <p key={here} aria-live="polite" data-testid="step" className="mx-auto min-h-[3em] max-w-2xl text-center text-xl text-balance">{step.text.split(" ").map((w, k) => <span key={k}><span className="word" style={{ animationDelay: `${k * 90}ms` }}>{w}</span> </span>)}</p></div>
        <section className="hud-panel mx-auto flex w-full max-w-xl items-center gap-5 lg:grid lg:justify-items-center"><Lens photo={photo} box={end.box!} shown={step.kind === "spot"} />
          <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px] lg:w-full"><dt className="text-soft">{t.place}</dt><dd className="break-words">{place}</dd><dt className="text-soft">{t.seen}</dt><dd>{seen}</dd>{sure !== null && <><dt className="text-soft">{t.sure}</dt><dd>{Math.round(sure * 100)}%</dd></>}<dt className="text-soft">{t.spot}</dt><dd>{t.across} {Math.round(mid(end.box!).x)}%, {t.down} {Math.round(mid(end.box!).y)}%</dd></dl></section></div>
      {(heard || micError) && <p role="alert" className="text-center text-soft">{heard || micError}</p>}
      <div className="mx-auto grid w-full max-w-xl grid-cols-2 gap-2 lg:flex lg:max-w-none lg:flex-wrap lg:justify-center">{last ? <button className="btn btn-main" onClick={found}>{t.found}</button> : <button className="btn btn-main" onClick={() => go(i + 1)}>{t.next}</button>}
        {last ? <button className="btn" onClick={() => { setI(0); setAuto(true); setRound((r) => r + 1); }}>{t.replay}</button> : <button className="btn" onClick={() => setRound((r) => r + 1)}>{t.again}</button>}
        <button className="btn" onClick={missing}>{t.missing}</button><Link className="btn" href={`/live/${id}?lang=${lang}`}>{t.live}</Link>{i > 0 && <button className="btn" onClick={() => go(i - 1)}>{t.back}</button>}
        {supported && <button ref={orb} className={`btn ${i > 0 ? "" : "col-span-2"}`} onClick={listening ? stop : start}><Icon name={listening ? "stop" : "mic"} />{listening ? interim || (opening ? "…" : t.listening) : t.talk}</button>}</div>
      <p className="text-center text-[15px] text-soft">{t.note}</p></>}
  </div></div>;
}

const mid = (b: Box) => ({ x: (b.x + b.w / 2) * 100, y: (b.y + b.h / 2) * 100 });
/** The photo with a round cursor: it searches the view, visits the things it knows, turns to the right side, then locks onto the thing and links it with what lies around it. */
function Stage({ photo, step, hop, title, place, broken }: { photo: Photo; step: Step; hop: number; title: string; place: string; broken: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading"), ratio = photo.width / photo.height, scan = step.kind === "scan", box = scan ? step.near[hop].box : step.box, wide = Math.max(1, 1 / ratio);
  if (step.kind === "path") return <div className="relative mx-auto grid aspect-square w-full max-w-[min(100%,44dvh)] place-items-center text-cyan"><Rings className="absolute inset-0" deep /><svg viewBox="0 0 24 24" width="38%" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21V4M5 11l7-7 7 7" /></svg></div>;
  if (!photo.url || state === "error") return <div className="mx-auto grid aspect-[4/3] w-full max-w-xl place-items-center rounded-2xl border border-line p-6 text-center text-soft">{broken}</div>;
  const at = box ? mid(box) : { x: 50, y: 50 }, reach = box ? Math.max(box.w, box.h / ratio) : 0, spot = step.kind === "spot";
  const size = 100 * (spot || scan ? Math.max(0.16 * wide, reach * 1.6) : box ? Math.max(0.36 * wide, reach * 2) : Math.min(1, 1 / ratio) * 0.8); // share of the photo's width
  const round = { left: `${at.x}%`, top: `${at.y}%`, width: `${size}%` }, tags = spot ? step.near : scan ? step.near.slice(0, hop + 1) : [];
  return <div className="hud-stage" style={{ aspectRatio: `${photo.width} / ${photo.height}`, maxWidth: `min(100%, calc(50dvh * ${ratio}))` }}>
    <div className="absolute inset-0 overflow-hidden rounded-lg bg-black"><img src={photo.url} alt={`${title}, ${place}`} className="h-full w-full" ref={(el) => { if (el?.complete && el.naturalWidth) setState("ready"); }} onLoad={() => setState("ready")} onError={() => setState("error")} />
      <div className="hud-grid" />{state === "ready" && <><div className={`hud-dim ${box ? "" : "off"}`} style={round} />{!spot && <span className="hud-beam" />}<span className="hud-x" style={{ top: `${at.y}%` }} /><span className="hud-y" style={{ left: `${at.x}%` }} /></>}</div>
    <span className="hud-frame" aria-hidden="true"><i /><i /><i /><i /></span>
    {state === "ready" && <>
      {spot && <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${100 / ratio}`} aria-hidden="true">{step.near.map((n, k) => { const p = mid(n.box), dx = p.x - at.x, dy = (p.y - at.y) / ratio, far = Math.hypot(dx, dy), out = size / 2 / far; return out < 0.9 && <line key={k} className="hud-link" style={{ animationDelay: `${0.9 + k * 0.5}s` }} x1={at.x + dx * out} y1={at.y / ratio + dy * out} x2={p.x} y2={p.y / ratio} pathLength="1" />; })}</svg>}
      {tags.map((n, k) => { const p = mid(n.box); return <div key={`${step.kind}${k}`} className="hud-near" style={{ left: `${Math.min(88, Math.max(12, p.x))}%`, top: `${Math.min(92, Math.max(8, p.y + (scan ? (size * ratio) / 2 + 4 : 0)))}%`, animationDelay: `${spot ? 1.2 + k * 0.5 : 0.8}s` }}><span className="capitalize">{n.label}</span></div>; })}
      <div className={`hud-cursor ${spot ? "locked" : box ? "" : "searching"}`} style={round} data-testid="cursor" data-kind={step.kind}><Rings deep />{!box && <span className="hud-sweep" />}{spot && <><span className="hud-ping" /><b className={`hud-tag capitalize ${at.y < 26 ? "below" : ""}`}>{title}</b></>}</div></>}
    {state === "loading" && <div className="sweep" />}
  </div>;
}
/** A round magnifier with the thing itself. */
function Lens({ photo, box, shown }: { photo: Photo; box: Box; shown: boolean }) {
  const ratio = photo.width / photo.height, view = Math.min(1, Math.max(box.w, box.h / ratio) * 1.25), high = view * ratio; // the part of the photo in view, as shares of its width and height
  const pos = (c: number, v: number) => (v >= 1 ? 50 : (Math.min(1 - v, Math.max(0, c - v / 2)) / (1 - v)) * 100);
  return <div className={`hud-lens ${shown ? "on" : ""}`}><Rings className="absolute inset-0" />{photo.url && <div role="presentation" style={{ backgroundImage: `url("${photo.url}")`, backgroundSize: `${100 / view}% ${100 / high}%`, backgroundPosition: `${pos(box.x + box.w / 2, view)}% ${pos(box.y + box.h / 2, high)}%` }} />}</div>;
}
