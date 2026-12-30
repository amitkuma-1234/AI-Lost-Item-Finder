// Finds things in photos on this computer, without an AI key and without sending photos anywhere.
// Uses OWLv2 (Apache 2.0) to find things and Florence-2 (MIT) to place what OWLv2 is unsure of. Get them once with: npm run model. Started by: npm run local
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { AutoProcessor, env, Florence2ForConditionalGeneration, pipeline, RawImage } from "@huggingface/transformers";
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

const FLORENCE = "florence-2-large-ft", hasFlorence = existsSync(`${env.localModelPath}${FLORENCE}/onnx/vision_encoder_quantized.onnx`);
let loading; // about 1 GB of memory, so only once it is needed
const florence = () => (loading ??= (async () => {
  const net = await Florence2ForConditionalGeneration.from_pretrained(FLORENCE, { dtype: "q8", session_options: { enableCpuMemArena: false, intraOpNumThreads: 8 } });
  return { net, see: net.encode_image.bind(net), proc: await AutoProcessor.from_pretrained(FLORENCE) };
})().catch((e) => { loading = undefined; throw e; }));
/** One box per name. Florence-2 ALWAYS points somewhere, even for things that are not there, so ask only about things known to be in the photo. */
export async function place(jpeg, names) {
  const { net, see, proc } = await florence();
  const { data, info } = await sharp(jpeg).rotate().resize(1024, 1024, { fit: "inside" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const photo = await proc(new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3)), out = [];
  let seen; net.encode_image = async (x) => (seen ??= await see(x)); // the slow part, once for all names
  for (const label of names) {
    const ids = await net.generate({ ...proc.tokenizer(proc.construct_prompts(`<OPEN_VOCABULARY_DETECTION>${label}`)), ...photo, max_new_tokens: 60, num_beams: 1, do_sample: false });
    const box = proc.batch_decode(ids, { skip_special_tokens: false })[0].match(/(?<!<poly>)<loc_(\d+)><loc_(\d+)><loc_(\d+)><loc_(\d+)>/);
    if (box) out.push({ label, box: box.slice(1).map((n) => (Number(n) + 0.5) / 1000) });
  }
  return out;
}

let turn = Promise.resolve(); // one photo at a time keeps memory use flat
createServer(async (req, res) => {
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  // Browsers always send one of these; only the app's own server may ask.
  if (req.method !== "POST" || req.headers.origin || req.headers["sec-fetch-site"]) return send(405, {});
  try {
    const parts = []; let size = 0;
    for await (const c of req) { if ((size += c.length) > MAX) return send(413, {}); parts.push(c); }
    const { image, labels, threshold, names } = JSON.parse(Buffer.concat(parts).toString()), start = Date.now();
    if (names && !hasFlorence) return send(404, {});
    const photo = Buffer.from(image, "base64"), job = turn.then(() => (names ? place(photo, names) : find(photo, labels, threshold))); turn = job.catch(() => {});
    const found = await job;
    console.log(`${names ? "florence" : "detector"}: ${found.length} boxes in ${((Date.now() - start) / 1000).toFixed(1)}s, ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
    send(200, { found });
  } catch (e) { console.error("detector", e); send(500, {}); }
}).listen(PORT, "127.0.0.1", () => console.log(`detector ready on ${PORT}`));
