<p align="center"><img src="public/brand/app-icon.svg" width="120" alt="Blifark AI logo"></p>

# Blifark AI

**Lost Items. Found Intelligently.** Photograph your rooms, then ask "Meri car ki key kahan hai?" in Hindi, English or Hinglish. Blifark shows the photo, boxes the key, says where it was last seen and guides you there.

**How it answers:** it says and writes the room, the date of the photo, which way to look and the exact spot, and boxes the thing in the photo. **Take me there** shows the same way one step at a time. All of it comes from the photo, never from a guess. You can go on asking: "what is beside it?", "is it open?", "what is on the table?", "bedroom mein kya kya hai". When something is not found, the three newest photos are looked at again closely for that one thing. English is answered in English. Hindi, spoken or typed in any script, is answered in Hindi written in English letters ("Car key ko aakhri baar Bedroom mein dekha gaya tha") and read aloud by a Hindi voice. You can fix the language in Settings.

**How it is organised:** after login you see your places (Home, Office, Hostel or any name), each as one card with a search bar on top. A place opens to its rooms, with its own search for rooms and things. A room opens to its photos. Places, rooms and single photos can each be deleted there, after a confirmation.

**It also counts and understands descriptions:** "How many shampoo bottles are in the bathroom?" gives the number and where they are, and says which ones it is not sure about. "Something round that glows" or "I need something to make tea" finds the thing without its name.

**How it is organised:** a *place* (Home, Office) holds *rooms* (kitchen, hall, bathroom), and a room holds as many photos as you like, sorted by side: front, left, right, up and down. Search everywhere, or open a place or room and search only there, by voice or by typing. To fill a room quickly, use **Scan this room**: press Start and walk slowly, and the camera takes a photo of each new view by itself, up to 30. You check the photos before they are saved.

Built with Next.js 16, TypeScript, Tailwind 4, Supabase, and a swappable vision AI (Claude or Gemini). See [docs/PLAN.md](docs/PLAN.md) for phases and decisions.

<p align="center"><img src="docs/screenshots/desktop.png" width="98%" alt="Landing page"></p>

<p align="center"><img src="docs/screenshots/home.png" width="24%" alt="Ask by voice"> <img src="docs/screenshots/found.png" width="24%" alt="Boxed result"> <img src="docs/screenshots/guide.png" width="24%" alt="Guided step"> <img src="docs/screenshots/moved.png" width="24%" alt="Confirming a moved item"> </p>

<p align="center"><img src="docs/screenshots/places.png" width="24%" alt="Places with their rooms"> <img src="docs/screenshots/search-in-home.png" width="24%" alt="Searching inside one place"> <img src="docs/screenshots/scan.png" width="24%" alt="Room scan taking photos by itself"> <img src="docs/screenshots/scan-review.png" width="24%" alt="Checking the scan before saving"></p>

Screenshots use a drawn test photo, a drawn test camera and the test AI server.

## Set up

1. Install Node 22.13 or newer, then run `npm install`.
2. Create a project at [supabase.com](https://supabase.com) and one AI key: Anthropic **or** Gemini.
3. Run `npm run setup` (on Windows you can double-click `setup.cmd`). It asks for each key, writes `.env.local`, checks that every key works, logs you in to Supabase, and creates the tables, privacy rules and private photo storage. `npm run setup -- --check` only checks.
4. In Supabase, open Authentication > URL Configuration. Set your site address and add `http://localhost:3000/**` and `https://YOUR-DOMAIN/**` as redirect URLs.
5. Run `npm run dev` and open http://localhost:3000.

Password reset emails work in the same browser by default. To let the link open on any device, change the Supabase "Reset password" template link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`. Supabase's built-in email is heavily rate-limited, so connect your own SMTP service before launch.

**Without online accounts:** install Docker, run `npm run local` (on Windows you can double-click `start.cmd`), and open the address it prints. It starts Docker Desktop on Windows and the local database by itself. Data stays on your computer. Without an AI key it uses the offline detector below if you have run `npm run model`; otherwise open a photo and mark things by hand.

## Deploy

**Vercel:** import this repository at [vercel.com/new](https://vercel.com/new), add the variables from `.env.example`, and set `NEXT_PUBLIC_SITE_URL` to the public address. Camera and microphone need HTTPS, which Vercel provides.

**Cloudflare:** Workers & Pages > Create > import this repository, and name the Worker `ai-lost-item-finder` (another name must also be changed twice in `wrangler.jsonc`). Keep the build command `npm run build` and the deploy command `npx wrangler deploy`. Variables go in two places:

- Settings > Build > Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`. Without the first two the site is still built, with logging in switched off. After adding or changing them, build again.
- Settings > Variables and Secrets, as secrets: `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, and `GROQ_API_KEY` for speech.

Photos are cleaned by Cloudflare Images there, because sharp cannot run on Workers. Its free plan covers 5,000 changes a month (about one per photo), and free Workers get 10 ms of processor time per request, which may be too little for a busy page.

Before you open it to the public:

- Add your address under Supabase > Authentication > URL Configuration.
- Connect your own SMTP service in Supabase, or most sign-up emails will not arrive.
- Set `NEXT_PUBLIC_CONTACT_EMAIL`, and have someone qualified read the [privacy page](src/app/privacy/page.tsx). It describes what the code does, but it is not legal advice.
- Measure detection on real photos (below) and set a spending limit with your AI provider.
- Check that the name is free to use as a trademark.

## Choose the AI

| Variable | Meaning |
|---|---|
| `AI_PROVIDER` | `anthropic`, `gemini`, `groq`, or `local` for the offline detector. Empty means whichever key is set, in that order. |
| `AI_MODEL` | Empty means `claude-opus-5-6`, or `gemini-3.5-flash-lite` with `gemini-3.1-flash-lite` as a stand-in. |

**Groq (`GROQ_API_KEY`):** its vision model names things well but puts boxes in the wrong place, so Groq says what is in a photo and the offline detector below says where. Things OWLv2 finds only faintly are placed by Florence-2, which always points somewhere, so it is never asked about things nobody saw. Groq also understands unusual questions, compares two similar things, and turns speech into text in browsers without their own voice service. The free plan allowed about 3 photos a minute and 80 a day (200,000 tokens) when this was written. Photos are sent to Groq.

**Offline detector (no key):** `npm run model` downloads [OWLv2](https://huggingface.co/Xenova/owlv2-base-patch16-ensemble) and [Florence-2](https://huggingface.co/onnx-community/Florence-2-large-ft) (about 1 GB together, plus their packages in `detector/`), and `npm run local` starts it. Photos never leave the computer. It only looks for the list of things in `src/lib/ai/local.ts`, takes 5 to 30 seconds per photo (longer after a pause when memory is short) and up to 1.5 GB of memory on a laptop, cannot tell two similar things apart, and does not run on Vercel. Use an AI key for a public launch.

To add a provider, implement `Provider` in `src/lib/ai/provider.ts` and list it in `src/lib/ai/index.ts`. Google says Gemini free-tier content may be used to improve its products, so use a paid tier for photos of a home.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Search, language, moved items, navigation, and the database privacy rules on a real in-memory Postgres |
| `npm run test:e2e` | The whole app in Chrome against a local Supabase (needs Docker; first run `npx supabase start -x realtime,imgproxy,studio,postgres-meta,logflare,vector,edge-runtime,supavisor`). Only the paid AI is replaced by a test server. |
| `npm run accuracy` | The real AI on your own photos. This costs money. |

GitHub runs the first two, plus lint and type checks, on every push.

**Measure detection:** put JPG, PNG or WebP photos in `test-photos/` (never committed) and list what each contains in `test-photos/expected.txt`, for example `bedroom.jpg: car key, wallet, chashma`. The command reports how many were found and draws every box in `test-photos/results/report.html`.

## Known limits

- **Detection accuracy has not been measured on real photos yet.** The automated tests check the app around the AI, not the AI itself.
- Voice input depends on the browser. Chrome and Edge support it, Firefox does not; typing always works. Chrome sends audio to Google's speech service.
- "Left" and "right" are as seen in the photo, not from where you stand.
- Many keys look alike. When nothing sets two apart, Blifark asks instead of guessing.
- Room scan has been tested with a drawn camera picture, not yet on a real phone. The ring that shows which directions you have covered needs a motion sensor; without one the scan still works. It cannot know that a whole room is covered, so check the photos at the end.
- Each account can have 60 photos checked per hour, so two full scans use up an hour.
- Live look checks a frame about every 4 seconds, so its box can lag behind a moving camera.
- Dates and times are always shown in India time.
- Search covers the newest 8,000 detected things per person.
- The wordmark letters are outlined from Exo 2 (SIL Open Font License).
