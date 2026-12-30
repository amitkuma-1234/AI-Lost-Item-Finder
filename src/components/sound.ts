/** Sounds of the guide, made in the browser: a soft hum, the whir of the turning rings, a sweep when the cursor moves and two notes when it locks. No recordings. */
export type Whir = { move(): void; lock(): void; quiet(on: boolean): void; stop(): void };
const LOUD = 0.5, SOFT = 0.16;
export function whir(ctx: BaseAudioContext): Whir {
  const out = ctx.createGain(), now = () => ctx.currentTime; out.gain.setValueAtTime(0, now()); out.gain.linearRampToValueAtTime(LOUD, now() + 0.8);
  const limit = ctx.createDynamicsCompressor(); out.connect(limit).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const running: AudioScheduledSourceNode[] = [];
  const osc = (type: OscillatorType, f: number, to: AudioNode | AudioParam, level: number) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.value = level; o.connect(g); if (to instanceof AudioParam) g.connect(to); else g.connect(to); o.start(); running.push(o); return o; };
  // The hum of the machine.
  const low = ctx.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 320; low.connect(out);
  osc("sawtooth", 58, low, 0.16); osc("sawtooth", 58.7, low, 0.16); osc("triangle", 116, low, 0.12);
  // The rings: air and a thin motor tone that swell once per turn.
  const turn = ctx.createGain(); turn.gain.value = 0.55; turn.connect(out); osc("sine", 1.4, turn.gain, 0.4);
  const air = ctx.createBufferSource(), band = ctx.createBiquadFilter(), airGain = ctx.createGain(); air.buffer = noise; air.loop = true; band.type = "bandpass"; band.frequency.value = 950; band.Q.value = 2.2; airGain.gain.value = 0.32; osc("sine", 1.4, band.frequency, 380);
  air.connect(band).connect(airGain).connect(turn); air.start(); running.push(air);
  const motor = osc("triangle", 232, turn, 0.07); osc("sine", 1.4, motor.frequency, 14); osc("sine", 698, turn, 0.018);
  const note = (f: number, at: number, long: number, level: number, to = f) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = now() + at; o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + long); o.connect(g).connect(out); o.start(t); o.stop(t + long + 0.05); };
  return {
    move() {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = now(); s.buffer = noise; f.type = "bandpass"; f.Q.value = 3; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.4); f.frequency.exponentialRampToValueAtTime(600, t + 0.9);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.35); g.gain.linearRampToValueAtTime(0, t + 0.95); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + 1); note(210, 0, 0.8, 0.12, 560);
    },
    lock() { note(880, 0.75, 0.18, 0.4); note(1320, 0.92, 0.6, 0.4); note(90, 0.75, 0.5, 0.6, 45); },
    quiet(on) { out.gain.cancelScheduledValues(now()); out.gain.setTargetAtTime(on ? SOFT : LOUD, now(), 0.15); },
    stop() { out.gain.cancelScheduledValues(now()); out.gain.setTargetAtTime(0, now(), 0.08); running.forEach((n) => n.stop(now() + 0.5)); },
  };
}
/** Starts the sound. Browsers keep it silent until the page has been touched, so it then waits for the first touch. */
export function startWhir(): Whir | null {
  if (typeof AudioContext === "undefined") return null;
  const ctx = new AudioContext(), w = whir(ctx), wake = () => void ctx.resume(), hide = () => void (document.hidden ? ctx.suspend() : ctx.resume());
  if (ctx.state === "suspended") { wake(); addEventListener("pointerdown", wake, { once: true }); }
  document.addEventListener("visibilitychange", hide);
  return { ...w, stop() { removeEventListener("pointerdown", wake); document.removeEventListener("visibilitychange", hide); w.stop(); setTimeout(() => void ctx.close(), 700); } };
}
