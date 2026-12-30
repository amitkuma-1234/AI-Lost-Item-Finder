/** Turning rings of the finder. Only rotation is animated, so cheap phones keep up. */
export function Rings({ className = "" }: { className?: string }) {
  return <svg viewBox="0 0 200 200" aria-hidden="true" className={`rings ${className}`} fill="none">
    <g className="r1"><circle cx="100" cy="100" r="96" stroke="#25d8ff" strokeOpacity=".35" strokeWidth="1" /><circle cx="100" cy="100" r="96" stroke="#25d8ff" strokeWidth="3" strokeDasharray="70 80.8" pathLength="603" /></g>
    <g className="r2"><circle cx="100" cy="100" r="88" stroke="#8f8bff" strokeOpacity=".8" strokeWidth="6" strokeDasharray="1.5 7.71" pathLength="552.6" /></g>
    <g className="r3"><path d="M100 22a78 78 0 0 1 67.5 39M100 178a78 78 0 0 1-67.5-39" stroke="#25d8ff" strokeWidth="5" /><path d="M175 118a78 78 0 0 1-24 41M25 82a78 78 0 0 1 24-41" stroke="#e07bff" strokeWidth="2" /></g>
  </svg>;
}
