// Finds things in photos on this computer, without an AI key and without sending photos anywhere.
// Uses OWLv2 (Apache 2.0). Get it once with: npm run model. Started by: npm run local
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { env, pipeline, RawImage } from "@huggingface/transformers";
import sharp from "sharp";

env.allowRemoteModels = false; env.localModelPath = fileURLToPath(new URL("../models/", import.meta.url));
const PORT = Number(process.env.DETECTOR_PORT ?? 4020), MAX = 6_000_000;
const model = await pipeline("zero-shot-object-detection", "owlv2-base-patch16-ensemble", { dtype: "q8", session_options: { enableCpuMemArena: false, enableMemPattern: false, intraOpNumThreads: 8 } });

/** Boxes as fractions of the photo. The model wants a square, so the photo is padded at the right and bottom. */
export async function find(jpeg, labels, threshold) {
  const { data, info } = await sharp(jpeg).rotate().resize(960, 960, { fit: "inside" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const square = await sharp(data, { raw: info }).extend({ right: 960 - info.width, bottom: 960 - info.height, background: "#808080" }).raw().toBuffer();
  const out = await model(new RawImage(new Uint8ClampedArray(square), 960, 960, 3), labels.map((l) => `a photo of a ${l}`), { threshold });
  return out.map((o) => ({ label: labels[labels.findIndex((l) => `a photo of a ${l}` === o.label)], score: o.score, box: [o.box.xmin / info.width, o.box.ymin / info.height, o.box.xmax / info.width, o.box.ymax / info.height] }));
}

let turn = Promise.resolve(); // one photo at a time keeps memory use flat
createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  // Browsers always send one of these; only the app's own server may ask.
  if (req.method !== "POST" || req.headers.origin || req.headers["sec-fetch-site"]) return send(405, {});
  try {
    const parts = []; let size = 0;
    for await (const c of req) { if ((size += c.length) > MAX) return send(413, {}); parts.push(c); }
    const { image, labels, threshold } = JSON.parse(Buffer.concat(parts).toString()), start = Date.now();
    const job = turn.then(() => find(Buffer.from(image, "base64"), labels, threshold)); turn = job.catch(() => {});
    const found = await job;
    console.log(`detector: ${found.length} boxes in ${((Date.now() - start) / 1000).toFixed(1)}s, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
    send(200, { found });
  } catch (e) { console.error("detector", e); send(500, {}); }
}).listen(PORT, "127.0.0.1", () => console.log(`detector ready on ${PORT}`));
