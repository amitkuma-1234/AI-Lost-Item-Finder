import Link from "next/link";
import { logout } from "@/app/auth/actions";
import { DeleteAccount, Settings } from "@/components/settings";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Settings" };
export default async function SettingsPage() {
  const { db, userId, email } = await requireUser(), { data } = await db.from("profiles").select("display_name,lang").eq("id", userId).single();
  return <div className="grid gap-5"><h1>Settings</h1><Settings name={data?.display_name ?? ""} lang={data?.lang ?? "auto"} />
    <section className="card grid gap-2"><h2>Your privacy</h2><p className="text-soft">Location data is removed from every photo. Photos are private to you and the people you invite. They are sent to the AI service to find things, and nowhere else. Voice is turned into text by your browser’s own speech service. <Link href="/privacy" className="text-cyan underline underline-offset-4">Read more</Link></p></section>
    <form action={logout} className="card flex items-center justify-between gap-3"><p className="min-w-0 break-all">{email}</p><button className="btn">Log out</button></form><DeleteAccount email={email} /></div>;
}
