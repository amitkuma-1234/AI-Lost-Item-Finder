import { signup } from "@/app/auth/actions";
import { AuthForm } from "@/components/auth-form";
export const metadata = { title: "Create account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = await searchParams;
  return <AuthForm title="Create your account" action={signup} fields={["name", "email", "new"]} button="Create account" next={next} privacy links={[[`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`, "I have an account"]]} />;
}
