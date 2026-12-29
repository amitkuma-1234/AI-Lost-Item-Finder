# Blifark AI: build plan

Tagline: Lost Items. Found Intelligently.

## Accounts and keys you create

| What | Where | Goes in |
|---|---|---|
| Supabase project | supabase.com, New project | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` |
| One vision AI key | Anthropic Console or Google AI Studio | `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` |
| Hosting | vercel.com, import the GitHub repo | same variables in Project Settings |

Keys live in `.env.local` on your computer and in the host's settings. They never go in git or chat.

**Privacy choice:** Google states that Gemini free-tier content may be used to improve its products. For photos of a home, use a paid tier.

## Phases

1. Brand, database, privacy rules, sign up, login, logout, reset, account deletion
2. Spaces, bulk upload, camera, AI detection, box drawing and label correction
3. Voice and text search in Hindi, English and Hinglish, boxed results, naming, moved items
4. Home map, guided navigation, live look
5. "Before I leave", family sharing, stale room reminders, room scan
6. Launch pages, setup and accuracy tools, automatic tests on GitHub
7. With real keys: accuracy test on real photos, then deployment

## Main decisions

- **Search is mostly code, not AI.** Spelling, Hindi and Hinglish are handled by a word list plus synonyms saved at detection. It is quick, free and testable. AI is asked only when that finds nothing, and may only pick from labels that already exist.
- **AI never decides an unsure move.** A named item is relocated automatically only for one clear match. Otherwise the app asks.
- **Directions come from the photo or from you.** Between rooms, the app reads out only what you typed in the home map.
- **Privacy is enforced in the database** with row-level security, so a bug in a page cannot expose another user's data.
