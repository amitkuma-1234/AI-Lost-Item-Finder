"use client";
import { usePref } from "./use-pref";
/** Turning rings of the finder. They keep turning until the user stops them, and only rotation is animated, so cheap phones keep up. */
export function Rings({ className = "", deep = false }: { className?: string; deep?: boolean }) {
  const [motion] = usePref("motion");
  return <span aria-hidden="true" className={`rings ${motion ? "" : "still"} ${className}`}><svg viewBox="0 0 200 200" fill="none" stroke="currentColor">
    <g className="r1"><circle cx="100" cy="100" r="97" strokeOpacity=".35" /><path d="M100 3a97 97 0 0 1 84 48.5M100 197a97 97 0 0 1-84-48.5" strokeWidth="3.5" /></g>
    <g className="r2"><circle cx="100" cy="100" r="89" strokeOpacity=".75" strokeWidth="6" strokeDasharray="1.4 6.6" pathLength="560" /></g>
    <g className="r3"><path d="M100 20a80 80 0 0 1 69.3 40M169.3 140A80 80 0 0 1 100 180M30.7 140a80 80 0 0 1 0-80" strokeWidth="5.5" /><path d="m100 28 5 8h-10zM162 136l-9 .3 4.6-7.8zM38 136l4.400-7.500 4.600 7.800z" fill="currentColor" stroke="none" /></g>
    <g className="r4"><circle cx="100" cy="100" r="72" strokeOpacity=".45" strokeDasharray="2 4" /><circle cx="100" cy="28" r="4.500" fill="currentColor" stroke="none" /><path d="M48.100 50a72 72 0 0 1 47-21.800" strokeOpacity=".8" strokeWidth="2" /></g>
  </svg>{deep && <><i className="gyro g1" /><i className="gyro g2" /></>}</span>;
}
