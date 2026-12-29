"use client";
/** Last resort, shown when even the main layout fails. It cannot use the app's styles. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return <html lang="en"><body style={{ margin: 0, minHeight: "100vh", display: "grid", placeContent: "center", gap: 16, padding: 24, textAlign: "center", background: "#03040f", color: "#eef1ff", font: "17px/1.5 system-ui, sans-serif" }}>
    <title>Something went wrong | Blifark AI</title><h1 style={{ margin: 0 }}>Something went wrong</h1><p style={{ margin: 0 }}>Your photos are safe. Check your connection and try again.</p>
    <button onClick={retry} style={{ minHeight: 48, border: 0, borderRadius: 16, background: "#0b62e0", color: "#fff", font: "inherit", cursor: "pointer" }}>Try again</button></body></html>;
}
