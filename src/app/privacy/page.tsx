import Link from "next/link";
import { Logo } from "@/components/logo";
import { CONTACT, SiteFooter } from "@/components/site-footer";
export const metadata = { title: "Privacy", description: "What Blifark AI stores, who processes it and how to delete it." };

const pick = process.env.AI_PROVIDER || (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.GEMINI_API_KEY ? "gemini" : process.env.GROQ_API_KEY ? "groq" : "");
const AI = pick === "anthropic" ? "Anthropic (Claude)" : pick === "gemini" ? "Google (Gemini)" : pick === "groq" ? "Groq" : "Anthropic (Claude) or Google (Gemini)";
const PARTS: [string, string[]][] = [
  ["What is stored", ["Your name, email address and language choice. Your password is stored only in scrambled form by our login service.", "The photos you add, the things found in them, the names you give them, where they were seen before, your places, your rooms and your home map.", "How many times you used the AI, so that we can keep to fair limits."]],
  ["What is not stored", ["Location data. It is removed from every photo before it is saved.", "Live look frames. Each one is checked and then dropped.", "Your voice recordings and your questions."]],
  ["Who processes it", [`Supabase stores accounts, data and photos.`, `${AI} receives your photos and live look frames to find things in them, and sometimes the text of a question to understand it. Their own terms cover how they handle it.`, "The hosting service runs the app and may keep short technical logs, such as IP addresses.", "Your browser turns speech into text. Chrome sends the audio to Google to do this. You can type instead.", ...(process.env.GROQ_API_KEY ? ["Where the browser cannot do that, your recording goes to Groq, is turned into text and is not saved by us."] : [])]],
  ["Who can see it", ["You, and the people you invite to a room. They see that room only, and you can remove them at any time.", "We do not sell your data or show adverts."]],
  ["Cookies", ["Only the ones that keep you logged in. Your light or dark choice stays on your device. There is no tracking."]],
  ["Deleting", ["Delete a photo, a room or a whole place at any time. Settings > Delete account removes your login, photos and all other data from the live service. Backups held by Supabase expire on its own schedule."]],
];
export default function Privacy() {
  return <div className="mx-auto max-w-3xl px-5 py-5"><Link href="/" aria-label="Blifark AI home"><Logo /></Link>
    <main className="py-8"><h1 className="text-[34px]">Privacy</h1><p className="mt-2 text-soft">Photos of a home are personal. This page says plainly what happens to yours.</p>
      {PARTS.map(([t, list]) => <section key={t} className="mt-8"><h2>{t}</h2><ul className="mt-2 grid list-disc gap-2 pl-5">{list.map((x) => <li key={x}>{x}</li>)}</ul></section>)}
      {CONTACT && <section className="mt-8"><h2>Questions</h2><p className="mt-2">Write to <a className="text-cyan underline underline-offset-4" href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p></section>}</main><SiteFooter /></div>;
}
