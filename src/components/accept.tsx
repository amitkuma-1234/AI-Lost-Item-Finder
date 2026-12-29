"use client";
import { acceptInvite } from "@/app/(app)/actions";
import { useAction } from "./use-action";
export function Accept({ token }: { token: string }) { const { busy, error, run } = useAction(); return <><button className="btn btn-main" disabled={busy} onClick={() => run(() => acceptInvite(token))}>Join this space</button>{error && <p role="alert" className="text-bad">{error}</p>}</>; }
