// The decisions of a room scan, apart from the camera, so that they can be tested.
export const EYE = { w: 32, h: 24 }, MAX_SHOTS = 30, SECTORS = 12;
/** Brightness without its average, because cameras keep adjusting their exposure. */
export function gray(rgba: Uint8ClampedArray): Float32Array {
  const g = new Float32Array(rgba.length / 4); let sum = 0;
  for (let i = 0; i < g.length; i++) sum += g[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11;
  for (let i = 0; i < g.length; i++) g[i] -= sum / g.length;
  return g;
}
export const change = (a: Float32Array, b: Float32Array) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
export const FAST = 24;
/** moved: change since the last photo. shake: change since a moment ago. since: ms since the last photo. */
export function shouldShoot({ moved, shake, since }: { moved: number; shake: number; since: number }): boolean {
  if (since < 700) return false;
  if (moved >= 12 && shake < 7) return true; // a new view, and steady enough to be sharp
  return moved >= 18 && since >= 2000 && shake < FAST; // the phone never rests, so take the best there is
}
/** Where the back camera points, from the phone's motion sensor: compass sector 0 to 11, and up or down. */
export function facing(alpha: number, beta: number, gamma: number): { sector: number; tilt: "up" | "down" | null } {
  const [a, b, g] = [alpha, beta, gamma].map((d) => (d * Math.PI) / 180);
  const x = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g)), y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g)), z = -Math.cos(b) * Math.cos(g);
  const turn = (Math.atan2(x, y) / (2 * Math.PI) + 1) % 1, pitch = (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI;
  return { sector: Math.floor(turn * SECTORS) % SECTORS, tilt: pitch > 30 ? "up" : pitch < -30 ? "down" : null };
}
