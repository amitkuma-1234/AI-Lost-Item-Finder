import Link from "next/link";
export const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
export function SiteFooter() {
  return <footer className="mt-16 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line py-5 text-soft"><span>Blifark AI</span>
    <span className="flex gap-6"><Link className="py-2 underline underline-offset-4" href="/privacy">Privacy</Link>{CONTACT && <a className="py-2 underline underline-offset-4" href={`mailto:${CONTACT}`}>Contact</a>}</span></footer>;
}
