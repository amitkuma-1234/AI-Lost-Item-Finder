import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/supabase/server";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return <><main className="mx-auto min-h-full max-w-2xl px-4 pt-[max(20px,env(safe-area-inset-top))] pb-28">{children}</main><Nav /></>;
}
