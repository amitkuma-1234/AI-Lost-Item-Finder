import { reset } from "@/app/auth/actions";
import { AuthForm } from "@/components/auth-form";
export const metadata = { title: "New password" };
export default function Page() { return <AuthForm title="Choose a new password" action={reset} fields={["new"]} button="Save password" links={[["/forgot", "Send a new link"]]} />; }
