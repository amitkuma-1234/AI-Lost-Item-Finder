"use client";
import Link from "next/link";
import { useActionState } from "react";
import type { FormState } from "@/app/auth/actions";
import { Logo } from "./logo";

type Field = "name" | "email" | "password" | "new";
const F: Record<Field, { name: string; label: string; type: string; auto: string }> = {
  name: { name: "name", label: "Your name", type: "text", auto: "name" }, email: { name: "email", label: "Email", type: "email", auto: "email" },
  password: { name: "password", label: "Password", type: "password", auto: "current-password" }, new: { name: "password", label: "New password (8 or more characters)", type: "password", auto: "new-password" },
};
/** False when the site was built without its database, see scripts/build.mjs. */
const CONNECTED = !process.env.NEXT_PUBLIC_SUPABASE_URL?.endsWith(".invalid");
export function AuthForm({ title, action, fields, button, next = "", note, privacy, links }: { title: string; action: (s: FormState, f: FormData) => Promise<FormState>; fields: Field[]; button: string; next?: string; note?: string; privacy?: boolean; links: [string, string][] }) {
  const [state, run, busy] = useActionState(action, {});
  return <main className="mx-auto grid min-h-full max-w-md content-center gap-6 px-5 py-8"><Link href="/" aria-label="Blifark AI home"><Logo /></Link>
    <form action={run} className="card grid gap-4 p-6"><h1>{title}</h1>
      {!CONNECTED && <p role="status" className="text-bad">Accounts are not open yet. This site is still being set up.</p>}
      {(state.error ?? note) && <p role="alert" className="text-bad">{state.error ?? note}</p>}{state.ok && <p role="status" className="text-cyan">{state.ok}</p>}
      {fields.map((k) => <label key={k} className="grid gap-1">{F[k].label}<input className="field" name={F[k].name} type={F[k].type} autoComplete={F[k].auto} required minLength={k === "new" ? 8 : undefined} maxLength={k === "name" ? 60 : 200} /></label>)}
      <input type="hidden" name="next" value={next} /><button className="btn btn-main" disabled={busy || !CONNECTED}>{busy ? "Please wait…" : button}</button>
      {privacy && <p className="text-[15px] text-soft">Your photos are sent to an AI service to find things in them. <Link href="/privacy" className="text-cyan underline underline-offset-4">Read about privacy</Link></p>}</form>
    <p className="flex flex-wrap justify-center gap-x-6">{links.map(([href, label]) => <Link key={href} href={href} className="py-2 text-cyan underline underline-offset-4">{label}</Link>)}</p></main>;
}
