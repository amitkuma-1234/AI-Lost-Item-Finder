<p align="center"><img src="public/brand/app-icon.svg" width="120" alt="Blifark AI logo"></p>

# Blifark AI

**Lost Items. Found Intelligently.** Photograph your rooms, then ask "Meri car ki key kahan hai?" in Hindi, English or Hinglish. Blifark shows the photo, boxes the key, says where it was last seen and guides you there.

Built with Next.js 16, TypeScript, Tailwind 4, Supabase, and a swappable vision AI (Claude or Gemini). See [docs/PLAN.md](docs/PLAN.md) for phases and decisions.

<p align="center"><img src="docs/screenshots/home.png" width="24%" alt="Ask by voice"> <img src="docs/screenshots/found.png" width="24%" alt="Boxed result"> <img src="docs/screenshots/guide.png" width="24%" alt="Guided step"> <img src="docs/screenshots/moved.png" width="24%" alt="Confirming a moved item"> </p>

Screenshots use a drawn test photo and the test AI server.

## Set up

1. Install Node 22.13 or newer, then run `npm install`.
2. Create a project at [supabase.com](https://supabase.com). Run `npx supabase login`, `npx supabase link`, then `npx supabase db push --remote` to create the tables, privacy rules and private photo storage.
3. Copy `.env.example` to `.env.local` and fill it in. You need one AI key: Anthropic **or** Gemini.
4. In Supabase, open Authentication > URL Configuration. Set your site address and add `http://localhost:3000/**` and `https://YOUR-DOMAIN/**` as redirect URLs.
5. Run `npm run dev` and open http://localhost:3000.

Password reset emails work in the same browser by default. To let the link open on any device, change the Supabase "Reset password" template link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`. Supabase's built-in email is heavily rate-limited, so connect your own SMTP service before launch.

## Deploy

Import this repository at [vercel.com/new](https://vercel.com/new), add the variables from `.env.example`, and set `NEXT_PUBLIC_SITE_URL` to the public address. Camera and microphone need HTTPS, which Vercel provides.

## Choose the AI

| Variable | Meaning |
|---|---|
| `AI_PROVIDER` | `anthropic` or `gemini`. Empty means whichever key is set. |
| `AI_MODEL` | Empty means `claude-opus-5-6` or `gemini-3.8-flash`. |

To add a provider, implement `Provider` in `src/lib/ai/provider.ts` and list it in `src/lib/ai/index.ts`. Google says Gemini free-tier content may be used to improve its products, so use a paid tier for photos of a home.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Search, language, moved items, navigation, and the database privacy rules on a real in-memory Postgres |
| `npm run test:e2e` | The whole app in Chrome against a local Supabase (`npx supabase start`, needs Docker). Only the paid AI is replaced by a test server. |

## Known limits

- **Detection accuracy has not been measured on real photos yet.** The automated tests check the app around the AI, not the AI itself.
- Voice input depends on the browser. Chrome and Edge support it, Firefox does not; typing always works. Chrome sends audio to Google's speech service.
- "Left" and "right" are as seen in the photo, not from where you stand.
- Many keys look alike. When nothing sets two apart, Blifark asks instead of guessing.
- Live look checks a frame about every 4 seconds, so its box can lag behind a moving camera.
- Search covers the newest 8,000 detected things per person.
- The wordmark letters are outlined from Exo 2 (SIL Open Font License).
