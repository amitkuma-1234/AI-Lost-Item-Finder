// Downloads the free offline detector, about 160 MB. Run: npm run model
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const NAME = "owlv2-base-patch16-ensemble", FROM = `https://huggingface.co/Xenova/${NAME}/resolve/main/`, TO = `models/${NAME}/`;
mkdirSync(`${TO}onnx`, { recursive: true });
for (const f of ["config.json", "preprocessor_config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json", "onnx/model_quantized.onnx"]) {
  if (existsSync(TO + f)) { console.log("have", f); continue; }
  console.log("getting", f);
  const res = await fetch(FROM + f); if (!res.ok) throw new Error(`${f}: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer()), size = Number(res.headers.get("content-length"));
  if (!res.headers.get("content-encoding") && size && size !== data.length) throw new Error(`${f} did not arrive completely. Run this again.`);
  writeFileSync(TO + f, data);
}
console.log("Model ready. Start the app with: npm run local", createHash("sha256").update(readFileSync(`${TO}onnx/model_quantized.onnx`)).digest("hex").slice(0, 12));
