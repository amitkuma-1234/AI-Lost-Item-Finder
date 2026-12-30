import { afterEach, expect, it, vi } from "vitest";
import { nameThings } from "@/lib/ai/groq";
import { cleanPhoto } from "@/lib/images";
import sharp from "sharp";

afterEach(() => vi.unstubAllGlobals());
const photo = async () => cleanPhoto(await sharp({ create: { width: 300, height: 200, channels: 3, background: "#888" } }).jpeg().toBuffer());
const key = { name: "Key", hindi: "चाबी", also: ["chaabi"], look: "steel" }, ok = (thing: object) => Response.json({ choices: [{ message: { content: JSON.stringify({ things: [thing] }) } }] });

it("the surface is kept with the name", async () => {
  vi.stubGlobal("fetch", async () => ok({ ...key, where: { en: "on the bed.", hi: "बिस्तर पर।", hinglish: "bed par" } }));
  expect(await nameThings(await photo(), "")).toEqual([{ ...key, name: "key", where: { en: "on the bed", hi: "बिस्तर पर", hinglish: "bed par" } }]);
});
it("when the long answer breaks off, the names alone are asked for", async () => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (_: string, o: { body: string }) => { asked.push(o.body); return asked.length === 1 ? Response.json({ error: { code: "json_validate_failed" } }, { status: 400 }) : ok(key); });
  expect(await nameThings(await photo(), "")).toEqual([{ ...key, name: "key", where: null }]);
  expect(asked).toHaveLength(2); expect(asked[0]).toContain("where:"); expect(asked[1]).not.toContain("where:");
});
it("a used-up daily limit is not asked twice", async () => {
  let n = 0; vi.stubGlobal("fetch", async () => { n++; return new Response("Rate limit reached on tokens per day (TPD)", { status: 429 }); });
  await expect(nameThings(await photo(), "")).rejects.toMatchObject({ code: "limit" }); expect(n).toBe(1);
});
it("a full minute is told apart from a used-up day", async () => {
  vi.stubGlobal("fetch", async () => new Response("Rate limit reached on tokens per minute (TPM)", { status: 429 }));
  await expect(nameThings(await photo(), "")).rejects.toMatchObject({ code: "busy" });
});
