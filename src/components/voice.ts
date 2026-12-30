"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Lang, LangSetting } from "@/lib/types";
import { Recorder } from "./recorder";

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = EventTarget & { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null; onaudiostart: (() => void) | null; onlevel?: ((v: number) => void) | null };
let broken = false; // the browser's own speech service failed, so the server's is used from then on
const engine = (): (new () => Recognition) | undefined => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const own = w.SpeechRecognition ?? w.webkitSpeechRecognition, server = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices && !!document.querySelector('meta[name="voice-server"]');
  return server && (broken || !own) ? Recorder : own;
};
const MIC_WAIT = 8; // seconds an allowed microphone may take to open
const never = () => () => {};
const ERRORS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser settings, or type instead.", "service-not-allowed": "Voice is not available in this browser. Please type instead.",
  "no-speech": "I did not hear anything. Tap and try again.", "audio-capture": "No microphone was found. Please type instead.", network: "Voice needs an internet connection. Please type instead.", server: "Voice is busy right now. Try again in a minute, or type instead.",
};

/** Speech to text, with a sound level for the orb. Falls back to typing where the browser has no support. */
export function useVoice(setting: LangSetting, onText: (text: string) => void) {
  const supported = useSyncExternalStore(never, () => !!engine(), () => false);
  const [listening, setListening] = useState(false), [opening, setOpening] = useState(false), [interim, setInterim] = useState(""), [error, setError] = useState("");
  const orb = useRef<HTMLButtonElement>(null), rec = useRef<Recognition | null>(null), cleanup = useRef<() => void>(() => {}), latest = useRef(onText);
  useEffect(() => { latest.current = onText; });
  const level = (v: number) => orb.current?.style.setProperty("--level", v.toFixed(2));

  const meter = useCallback(async () => {
    // Android lets only one user have the microphone, so there the orb follows recognised words instead.
    if (/android/i.test(navigator.userAgent) || !navigator.mediaDevices) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!rec.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const ctx = new AudioContext(), an = ctx.createAnalyser(), data = new Uint8Array(128); an.fftSize = 256;
      ctx.createMediaStreamSource(stream).connect(an);
      let frame = 0;
      const tick = () => { an.getByteTimeDomainData(data); level(Math.min(1, Math.max(...data.map((v) => Math.abs(v - 128))) / 50)); frame = requestAnimationFrame(tick); };
      tick();
      cleanup.current = () => { cancelAnimationFrame(frame); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); };
    } catch { /* The orb simply stays calm. */ }
  }, []);
  const stop = useCallback(() => rec.current?.stop(), []);
  const start = useCallback(() => {
    const Engine = engine();
    if (!Engine || rec.current) return;
    speechSynthesis?.cancel(); setError(""); setInterim("");
    const r = new Engine(); rec.current = r;
    r.lang = setting === "en" ? "en-IN" : "hi-IN"; r.interimResults = true; r.continuous = false;
    let final = "";
    r.onresult = (e) => { const list = Array.from(e.results); const text = list.map((x) => x[0].transcript).join(""); setInterim(text); if (list.every((x) => x.isFinal)) final = text; level(0.4 + Math.random() * 0.6); };
    r.onlevel = level;
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      if (!broken && Engine !== Recorder && ["network", "service-not-allowed", "language-not-supported"].includes(e.error)) { broken = true; if (engine() === Recorder) { setError("Voice is ready now. Tap and say it again."); return; } }
      setError(ERRORS[e.error] ?? "Voice did not work. Please type instead.");
    };
    let waited = 0;
    // Chrome can hang without any error when the microphone does not open. Time spent on the permission question does not count.
    const watch = setInterval(async () => {
      const allowed = await navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => p.state === "granted", () => true);
      if (rec.current === r && allowed !== false && ++waited >= MIC_WAIT) { clearInterval(watch); r.onend?.(); r.abort(); setError("The microphone did not start. Close other apps that use it or restart the browser, or type instead."); }
    }, 1000);
    const opened = () => { clearInterval(watch); setOpening(false); };
    r.onaudiostart = opened;
    r.onend = () => { opened(); if (rec.current !== r) return; rec.current = null; cleanup.current(); cleanup.current = () => {}; level(0); setListening(false); setInterim(""); if (final.trim()) latest.current(final.trim()); };
    try { r.start(); setListening(true); setOpening(true); if (Engine !== Recorder) void meter(); } catch { opened(); rec.current = null; setError("Voice did not start. Please try again."); }
  }, [setting, meter]);
  useEffect(() => { if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices(); }, []); // Chrome loads its voices only once asked
  useEffect(() => () => { const r = rec.current; rec.current = null; r?.onend?.(); r?.abort(); cleanup.current(); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }, []);
  return { supported, listening, opening, interim, error, orb, start, stop };
}

/** Reads text aloud, and says when it has ended. False when this browser cannot speak. Hinglish arrives as Devanagari because Hindi voices need it. */
export function speak(text: string, lang: Lang, onEnd?: () => void): boolean {
  if (!text || typeof speechSynthesis === "undefined") return false;
  speechSynthesis.cancel();
  const code = lang === "en" ? "en-IN" : "hi-IN", u = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices();
  u.lang = code; u.voice = (lang === "en" ? voices.find((v) => /UK English Male|\bDaniel\b|\bGeorge\b|\bRyan\b/.test(v.name)) : undefined) ?? voices.find((v) => v.lang.replace("_", "-") === code) ?? voices.find((v) => v.lang.startsWith(code.slice(0, 2))) ?? null; u.rate = 0.96; if (onEnd) u.onend = onEnd;
  if (u.voice) u.lang = u.voice.lang;
  speechSynthesis.speak(u); return voices.length > 0;
}
