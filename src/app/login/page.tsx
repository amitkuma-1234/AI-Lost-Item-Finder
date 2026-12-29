import { login } from "@/app/auth/actions";
import { AuthForm } from "@/components/auth-form";
export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; problem?: string }> }) {
  const { next = "", problem } = await searchParams, q = next ? `?next=${encodeURIComponent(next)}` : "";
  return <AuthForm title="Welcome back" action={login} fields={["email", "password"]} button="Log in" next={next} note={problem ? "That link has expired or was already used." : undefined} links={[[`/signup${q}`, "Create account"], ["/forgot", "Forgot password"]]} />;
}
