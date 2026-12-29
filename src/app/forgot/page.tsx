import { forgot } from "@/app/auth/actions";
import { AuthForm } from "@/components/auth-form";
export const metadata = { title: "Reset password" };
export default function Page() { return <AuthForm title="Reset your password" action={forgot} fields={["email"]} button="Send reset link" links={[["/login", "Back to log in"]]} />; }
