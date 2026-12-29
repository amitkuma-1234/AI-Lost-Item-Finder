import { Accept } from "@/components/accept";
import { Logo } from "@/components/logo";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Invite", robots: { index: false } };
export default async function Invite({ params }: { params: Promise<{ token: string }> }) { await requireUser(); return <main className="mx-auto grid min-h-full max-w-md content-center gap-6 p-5"><Logo /><div className="card grid gap-4 p-6"><h1>You are invited</h1><p className="text-soft">Someone wants to share a space with you. You will see its photos and can add your own.</p><Accept token={(await params).token} /></div></main>; }
