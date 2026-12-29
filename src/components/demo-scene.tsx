/** Drawn example for the landing page: a desk is scanned, the key is boxed, the answer appears. */
export function DemoScene() {
  return <figure className="demo" aria-label="Example: someone asks where the car key is. Blifark boxes it on the table, left of the laptop.">
    <div className="demo-room" aria-hidden="true">
      <div className="demo-radar" />
      <svg viewBox="0 0 480 400" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="absolute inset-0 h-full w-full">
        <g stroke="#3a4796"><path d="M0 330h480M40 60h110v92H40zM95 60v92M40 106h110" /><path d="M372 96h84M382 96V60h12v36M398 96V52h13v44M418 96l10-38 12 3-9 35" /></g>
        <g stroke="#7f8cf0"><path d="M44 262h392v14H44zM70 276v96M410 276v96" fill="#0a1032" /><path d="M214 172h116v78H214z" fill="#0c1440" /><path d="M196 262l18-12h116l18 12z" fill="#0c1440" /><path d="M232 194h46M232 208h72M232 222h34" stroke="#4657c4" /><path d="M374 226h30v36h-30zM404 234h8a8 8 0 0 1 0 18h-8" fill="#0c1440" /><path d="M384 216c-4-6 4-8 0-15M395 216c-4-6 4-8 0-15" stroke="#4657c4" /></g>
        <g stroke="#7ff0ff" strokeWidth="3.5"><circle cx="112" cy="248" r="10" /><path d="M122 248h42M152 248v9M162 248v9" /></g>
      </svg>
      <div className="lock demo-lock"><i /><i /><i /><i /></div>
    </div>
    <figcaption className="demo-talk" aria-hidden="true"><p className="demo-ask">Meri car ki key kahan hai?</p><p className="demo-say">Bedroom mein, table par, laptop ke left mein.</p><p className="text-center text-sm text-[#a3abd0]">Example</p></figcaption>
  </figure>;
}
