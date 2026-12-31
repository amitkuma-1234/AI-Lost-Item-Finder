import { spawn, type ChildProcess } from "node:child_process";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanPhoto, crop } from "@/lib/images";
import { withoutMetadata } from "@/lib/pixels";
import { safeNext } from "@/lib/safe-next";

let server: ChildProcess;
beforeAll(async () => {
  Object.assign(process.env, { ANTHROPIC_API_KEY: "test", AI_PROVIDER: "anthropic", ANTHROPIC_BASE_URL: "http://127.0.0.1:4010" });
  server = spawn(process.execPath, ["e2e/ai-server.mjs"]);
  await new Promise<void>((ok) => server.stdout!.once("data", () => ok()));
});
afterAll(() => { server.kill(); });
const jpg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#888" } }).withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "28/1 36/1 0/1" } }).jpeg().toBuffer();

describe("AI adapter through the real SDK", () => {
  it("turns pixel boxes into 0..1 boxes", async () => {
    const { detect } = await import("@/lib/ai"), found = await detect(await cleanPhoto(await jpg(1000, 750)), "Bedroom");
    expect(found.map((f) => f.label)).toEqual(["car key", "laptop"]);
    expect(found[0]).toMatchObject({ x: 0.12, y: 0.64 }); expect(found[0].w).toBeCloseTo(0.14); expect(found[0].area_box?.x).toBeCloseTo(0.04);
  }, 20_000);
  it("a find is believed only when a close look agrees", async () => {
    const { confirms } = await import("@/lib/ai"), img = await cleanPhoto(await jpg(300, 300)); expect(await confirms(img, img, "Torch", [])).toBe(true); expect(await confirms(img, img, "glasses", ["scissors"])).toBe(false);
  });
  it("an empty photo gives an empty list", async () => { const { detect } = await import("@/lib/ai"); expect(await detect(await cleanPhoto(await jpg(300, 300)), "x")).toEqual([]); });
});
describe("photo cleaning", () => {
  it("removes GPS and keeps Claude from resizing", async () => {
    const out = await cleanPhoto(await jpg(4000, 3000)), m = await sharp(out.data).metadata();
    expect(m.exif).toBeUndefined(); expect([m.width, m.height]).toEqual([out.width, out.height]); expect(Math.ceil(out.width / 28) * Math.ceil(out.height / 28)).toBeLessThanOrEqual(4784);
  });
  it("rejects files that only claim to be photos", async () => { await expect(cleanPhoto(Buffer.from("<svg/>"))).rejects.toThrow(); await expect(cleanPhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'))).rejects.toThrow(); });
  it("crops at the photo's edge", async () => { const c = await crop(await cleanPhoto(await jpg(500, 400)), { x: 0.9, y: 0.9, w: 0.1, h: 0.1 }); expect(c.width).toBeGreaterThan(0); });
});
it("login never forwards to another site", () => { for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "", null]) expect(safeNext(bad)).toMatch(/^\/(spaces)?$/); expect(safeNext("/invite/abc")).toBe("/invite/abc"); });
it("on Cloudflare the GPS data is cut out of the file itself", async () => {
  const dirty = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#c33" } }).withExif({ IFD3: { GPSLatitudeRef: "N", GPSLatitude: "28/1 36/1 0/1" } }).jpeg().toBuffer(), clean = withoutMetadata(dirty);
  expect((await sharp(dirty).metadata()).exif).toBeDefined(); const m = await sharp(clean).metadata(); expect(m.exif).toBeUndefined(); expect([m.width, m.height]).toEqual([60, 40]);
  expect(await sharp(clean).raw().toBuffer()).toEqual(await sharp(dirty).raw().toBuffer()); // the picture is untouched
  expect(() => withoutMetadata(Buffer.from("<svg/>"))).toThrow();
});
