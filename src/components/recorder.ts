"use client";
const QUIET = 1300, NOTHING = 7000, LONGEST = 12_000, LOUD = 0.045;

/** Records one sentence and has the server turn it into text. It behaves like the browser's own SpeechRecognition. */
export class Recorder extends EventTarget {
  lang = "hi-IN"; interimResults = false; continuous = false;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null; onend: (() => void) | null = null; onaudiostart: (() => void) | null = null; onlevel: ((v: number) => void) | null = null;
  private off = false; private media: MediaRecorder | null = null; private free = () => {};
  start() { void this.run(); }
  stop() { if (this.media?.state === "recording") this.media.stop(); else this.abort(); }
  abort() { this.off = true; this.free(); this.onend?.(); }
  private fail(error: string) { if (this.off) return; this.onerror?.({ error }); this.abort(); }
  private async run() {
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return this.fail(e instanceof DOMException && e.name === "NotFoundError" ? "audio-capture" : "not-allowed"); }
    if (this.off) return stream.getTracks().forEach((t) => t.stop());
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)), media = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32_000 }), parts: Blob[] = [];
    const ctx = new AudioContext(), an = ctx.createAnalyser(), wave = new Float32Array(1024); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
    const begun = Date.now(); let heard = 0;
    const watch = setInterval(() => {
      an.getFloatTimeDomainData(wave); const loud = Math.max(...wave.map(Math.abs)), now = Date.now(); this.onlevel?.(Math.min(1, loud * 2.5));
      if (loud > LOUD) heard = now;
      if (!heard && now - begun > NOTHING) this.fail("no-speech"); else if ((heard && now - heard > QUIET) || now - begun > LONGEST) this.stop();
    }, 60);
    this.free = () => { this.free = () => {}; clearInterval(watch); if (media.state === "recording") media.stop(); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); };
    media.ondataavailable = (e) => parts.push(e.data);
    media.onstop = async () => {
      this.free(); if (this.off) return;
      if (!heard) return this.fail("no-speech");
      try {
        const f = new FormData(); f.set("audio", new Blob(parts, { type: media.mimeType })); f.set("lang", this.lang.slice(0, 2));
        const res = await fetch("/api/voice", { method: "POST", body: f }), { text } = (await res.json()) as { text?: string };
        if (this.off) return;
        if (!res.ok) return this.fail("server"); if (!text) return this.fail("no-speech");
        this.onresult?.({ results: [{ isFinal: true, 0: { transcript: text } }] }); this.onend?.();
      } catch { this.fail("network"); }
    };
    this.media = media; media.start(); this.onaudiostart?.();
  }
}
