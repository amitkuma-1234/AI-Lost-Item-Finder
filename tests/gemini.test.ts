import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { geminiProvider } from "@/lib/ai/gemini";

const Out = z.object({ ok: z.boolean() }), good = () => Response.json({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] });
const bad = (status: number, message: string) => Response.json({ error: { code: status, message } }, { status });
/** Answers by model and keeps the order in which the models were asked. */
const serve = (answer: (model: string) => Response) => { const asked: string[] = []; vi.stubGlobal("fetch", async (url: string | URL | Request) => { const m = /models\/([^:]+):/.exec(url instanceof Request ? url.url : String(url))![1]; asked.push(m); return answer(m); }); return asked; };
const ask = () => geminiProvider(undefined, 1).ask(Out, "", ["hi"], "low");
beforeEach(() => vi.stubEnv("GEMINI_API_KEY", "test")); afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("asks the second model when the first is busy", async () => {
  const asked = serve((m) => (m.includes("3.5") ? bad(503, "high demand") : good()));
  expect(await ask()).toEqual({ ok: true }); expect(asked).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
});
it("says so when both have used up the day, without asking again", async () => {
  const asked = serve(() => bad(429, "quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier"));
  await expect(ask()).rejects.toMatchObject({ code: "limit" }); expect(asked).toHaveLength(2);
});
it("gives up as busy, not as used up, when the servers stay busy", async () => {
  serve(() => bad(503, "high demand")); await expect(ask()).rejects.toMatchObject({ code: "busy" });
});
it("a wrong key is reported at once", async () => {
  const asked = serve(() => bad(403, "bad key")); await expect(ask()).rejects.toMatchObject({ code: "config" }); expect(asked).toHaveLength(1);
});
