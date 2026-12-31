import Link from "next/link";
import { redirect } from "next/navigation";
import { DemoScene } from "@/components/demo-scene";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { session } from "@/lib/supabase/server";

const STEPS = [["Photograph your rooms", "One photo of each table, shelf and drawer is enough to begin."], ["Ask in your own words", "“Mera chashma kahan hai?” Speak or type, in Hindi, English or Hinglish."], ["Follow it to the spot", "See the photo with the thing boxed, then go room, table, spot."]];
const MORE = [["tag", "Moved things", "Name your keys once. When they turn up in a newer photo, their place updates. If Blifark is not sure, it asks you."], ["door", "Before you leave", "Mark what you carry. Check it all in one go before you step out."], ["rooms", "Shared with family", "Invite someone to one room, and remove them whenever you like."], ["camera", "Live look", "Point your camera at the table and let Blifark look with you."]] as const;

export default async function Landing() {
  if ((await session()).userId) redirect("/spaces");
  return <div className="mx-auto max-w-6xl px-5 py-5">
    <header className="flex items-center justify-between gap-3"><Logo /><Link className="btn" href="/login">Log in</Link></header>
    <main>
      <section className="grid items-center gap-10 py-10 md:grid-cols-[1fr_1.05fr] md:py-16">
        <div><h1 className="text-[clamp(38px,6vw,64px)] leading-[1.05]">Lost items. Found intelligently.</h1>
          <p className="mt-5 max-w-md text-lg text-soft">Photograph your rooms once. When something goes missing, ask, and Blifark shows you where it was last seen.</p>
          <Link className="btn btn-main mt-7 min-h-14 px-7 text-lg" href="/signup">Create free account</Link></div>
        <DemoScene />
      </section>
      <section className="py-10"><h2 className="text-[clamp(26px,4vw,38px)]">How it works</h2>
        <ol className="mt-6 grid gap-x-8 gap-y-7 md:grid-cols-3">{STEPS.map(([t, d], i) => <li key={t} className="border-t-2 border-violet pt-4"><h3 className="text-xl font-bold">{i + 1}. {t}</h3><p className="mt-1 text-soft">{d}</p></li>)}</ol></section>
      <section className="py-10"><h2 className="text-[clamp(26px,4vw,38px)]">Made for real, messy homes</h2>
        <ul className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2">{MORE.map(([icon, t, d]) => <li key={t} className="flex gap-4"><span className="mt-0.5 text-cyan"><Icon name={icon} size={30} /></span><div><h3 className="text-xl font-bold">{t}</h3><p className="mt-1 text-soft">{d}</p></div></li>)}</ul></section>
      <section className="card mt-8 grid gap-4 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-9"><div><h2 className="text-[clamp(24px,3.4vw,32px)]">Your home stays yours</h2><p className="mt-2 max-w-2xl text-soft">Only you and the people you invite can open your photos. Location data is removed from every one, and you can delete everything yourself. <Link className="text-cyan underline underline-offset-4" href="/privacy">How your data is handled</Link></p></div>
        <Link className="btn btn-main" href="/signup">Create free account</Link></section>
    </main><SiteFooter /></div>;
}
