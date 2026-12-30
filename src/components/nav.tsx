"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
const TABS = [["/home", "Find", "find"], ["/spaces", "Places", "rooms"], ["/items", "My things", "tag"], ["/leaving", "Leaving", "door"], ["/settings", "Settings", "gear"]] as const;
export function Nav() {
  const path = usePathname();
  if (path.startsWith("/guide") || path.startsWith("/live")) return null;
  return <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]"><ul className="mx-auto flex max-w-2xl">
    {TABS.map(([href, label, icon]) => { const on = path.startsWith(href) || (href === "/spaces" && /^\/(containers|photos|map)/.test(path)); return <li key={href} className="flex-1"><Link href={href} aria-current={on ? "page" : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-0.5 text-[13px] ${on ? "text-cyan" : "text-soft"}`}><Icon name={icon} />{label}</Link></li>; })}
  </ul></nav>;
}
