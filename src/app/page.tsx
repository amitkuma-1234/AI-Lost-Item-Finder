/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { session } from "@/lib/supabase/server";
export default async function Landing() {
  if ((await session()).userId) redirect("/home");
  return <main className="mx-auto flex min-h-full max-w-5xl flex-col px-5 py-6">
    <Logo />
    <div className="grid flex-1 items-center gap-8 py-8 md:grid-cols-2">
      <div className="order-2 md:order-1"><h1 className="text-[clamp(34px,6vw,54px)]">Lost items. Found intelligently.</h1>
        <p className="mt-4 max-w-md text-lg text-soft">Take photos of your rooms. Then just ask: “Meri car ki key kahan hai?” Blifark shows the photo, boxes the key and guides you to it.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Link className="btn btn-main" href="/signup">Create free account</Link><Link className="btn" href="/login">Log in</Link></div>
        <p className="mt-5 max-w-md text-[15px] text-soft">Works in Hindi, English and Hinglish. Your photos are private, and location data is removed from them.</p></div>
      <img className="order-1 mx-auto w-full max-w-[420px] light:hidden md:order-2" src="/brand/icon.svg" alt="" /><img className="order-1 mx-auto hidden w-full max-w-[420px] light:block md:order-2" src="/brand/icon-light.svg" alt="" />
    </div></main>;
}
