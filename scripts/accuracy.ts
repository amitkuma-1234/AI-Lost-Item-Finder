// Measures detection on your own photos with the real AI (this costs money). Run: npm run accuracy
// Put photos in test-photos/ and list what is in each in test-photos/expected.txt, one photo per line:
//   bedroom.jpg: car key, wallet, chashma
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import { detect, type Found } from "@/lib/ai";
import { cleanPhoto } from "@/lib/images";
import { search } from "@/lib/search";
import type { Detection } from "@/lib/types";
import { contentWords } from "@/lib/words";

const DIR = process.env.PHOTOS ?? "test-photos", OUT = `${DIR}/results`;
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The app's own search, so a hit here is a hit in the app. */
const hits = (thing: string, found: Found[], photo: string) => search(contentWords(thing), found.map((f, i): Detection => ({ ...f, id: String(i), photo_id: photo, space_id: photo, source: "ai", seen_at: "2026-01-01T00:00:00Z" })), [], []).hits.map((h) => Number(h.detection.id));

it("measures detection on real photos", async () => {
  expect(existsSync(DIR), `Create the folder ${DIR} and put photos in it`).toBe(true);
  const files = readdirSync(DIR).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)); expect(files.length, "No JPG, PNG or WebP photos found").toBeGreaterThan(0);
  const list = existsSync(`${DIR}/expected.txt`) ? readFileSync(`${DIR}/expected.txt`, "utf8").replace(/^\uFEFF/, "") : "", want = new Map<string, string[]>();
  for (const l of list.split(/\r?\n/)) { const m = l.match(/^(.+?\.\w+)\s*:(.*)$/); if (m) want.set(m[1].trim().toLowerCase(), m[2].split(",").map((s) => s.trim()).filter(Boolean)); }
  for (const f of want.keys()) if (!files.some((x) => x.toLowerCase() === f)) console.log(`expected.txt names ${f}, but there is no such photo`);
  const everything = [...new Set([...want.values()].flat())]; mkdirSync(OUT, { recursive: true });
  let right = 0, total = 0, absent = 0, falsely = 0, broken = 0; const rows: string[] = [], times: number[] = [];
  const one = async (f: string) => {
    const start = Date.now(); let html = `<h2>${esc(f)}</h2>`;
    try {
      const img = await cleanPhoto(readFileSync(`${DIR}/${f}`)), found = await detect(img, "room"); times.push((Date.now() - start) / 1000);
      const s = Math.max(img.width, img.height) / 1000, marks = found.map((d, i) => `<rect x="${d.x * img.width}" y="${d.y * img.height}" width="${d.w * img.width}" height="${d.h * img.height}" fill="none" stroke="#00e5ff" stroke-width="${3 * s}"/><text x="${d.x * img.width + 4 * s}" y="${d.y * img.height + 24 * s}" font-size="${24 * s}" font-family="sans-serif" font-weight="700" fill="#fff" stroke="#000" stroke-width="${5 * s}" paint-order="stroke">${i + 1}</text>`).join("");
      const name = `${f.replace(/\W+/g, "-")}.jpg`; await sharp(img.data).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${img.width}" height="${img.height}">${marks}</svg>`) }]).jpeg({ quality: 85 }).toFile(`${OUT}/${name}`);
      html += `<img src="${name}"><ol>${found.map((d) => `<li>${esc(d.label)} (${Math.round(d.confidence * 100)}%), ${esc(d.area?.en ?? "")}, ${esc(d.spot?.en ?? "")}</li>`).join("")}</ol>`;
      const mine = want.get(f.toLowerCase());
      if (mine) {
        const ok = new Set(mine.flatMap((t) => hits(t, found, f))); // "chaabi" and "car key" may be the same thing
        for (const t of new Set(mine)) { const n = mine.filter((x) => x === t).length, got = Math.min(n, hits(t, found, f).length); total += n; right += got; html += `<p>${got === n ? "✅" : "❌"} ${esc(t)}: ${got} of ${n}</p>`; }
        for (const t of everything.filter((x) => !mine.includes(x))) { absent++; const n = hits(t, found, f).filter((i) => !ok.has(i)); if (n.length) { falsely++; html += `<p>⚠️ ${esc(t)} is not listed for this photo, but box ${n.map((i) => i + 1).join(", ")} matched</p>`; } }
      }
    } catch (e) { broken++; html += `<p>❌ Could not be checked: ${esc((e as Error).message.slice(0, 200))}</p>`; }
    rows.push(html); console.log(`${rows.length}/${files.length} ${f}`);
  };
  const queue = [...files]; await Promise.all([1, 2, 3].map(async () => { for (let f = queue.shift(); f; f = queue.shift()) await one(f); }));
  const pct = (a: number, b: number) => (b ? `${a} of ${b} (${Math.round((a / b) * 100)}%)` : "not measured, expected.txt is missing or empty");
  const sum = [`Found: ${pct(right, total)}`, `Wrongly matched: ${pct(falsely, absent)}`, `Photos that failed: ${broken} of ${files.length}`, `Middle time per photo: ${times.sort((a, b) => a - b)[times.length >> 1]?.toFixed(1) ?? "-"} s`];
  writeFileSync(`${OUT}/report.html`, `<!doctype html><meta charset="utf-8"><title>Detection report</title><style>body{font:17px/1.5 system-ui;max-width:900px;margin:auto;padding:20px}img{max-width:100%}</style><h1>Detection report</h1>${sum.map((s) => `<p>${s}</p>`).join("")}<p>These numbers check names only. Look at each picture to judge whether the boxes sit on the right thing.</p>${rows.sort().join("")}`);
  console.log(`\n${sum.join("\n")}\nOpen ${OUT}/report.html to see the boxes.`);
  expect(broken, "Some photos could not be checked, see the report").toBe(0);
});
