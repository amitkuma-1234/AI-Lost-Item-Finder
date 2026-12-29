import type { Box } from "./types";

const EDGE = 2576, TOKENS = 4784; // Claude 4.7+ high-resolution tier

/** Python's round(): exact halves go to the even neighbour, as the API does. */
const pyRound = (n: number) => (Math.abs(n % 1) === 0.5 ? 2 * Math.round(n / 2) : Math.round(n));

/** Largest size Claude sees without resizing the image itself, so pixel boxes line up. */
export function claudeSize(width: number, height: number, edge = EDGE, tokens = TOKENS): [number, number] {
  const cells = (n: number) => Math.ceil(n / 28);
  const fits = (w: number, h: number) => cells(w) * 28 <= edge && cells(h) * 28 <= edge && cells(w) * cells(h) <= tokens;
  if (fits(width, height)) return [width, height];
  if (height > width) { const [h, w] = claudeSize(height, width, edge, tokens); return [w, h]; }
  const aspect = width / height;
  let lo = 1, hi = width;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (fits(mid, Math.max(pyRound(mid / aspect), 1))) lo = mid; else hi = mid;
  }
  return [lo, Math.max(pyRound(lo / aspect), 1)];
}

/** Corner coordinates in any scale to a clamped 0..1 box. Null when the box is empty or not a number. */
export function toBox(x1: number, y1: number, x2: number, y2: number, width: number, height: number): Box | null {
  const c = (n: number) => Math.min(1, Math.max(0, n));
  const [l, r] = [c(Math.min(x1, x2) / width), c(Math.max(x1, x2) / width)];
  const [t, b] = [c(Math.min(y1, y2) / height), c(Math.max(y1, y2) / height)];
  return r - l > 0.002 && b - t > 0.002 ? { x: l, y: t, w: r - l, h: b - t } : null;
}

export function iou(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}
