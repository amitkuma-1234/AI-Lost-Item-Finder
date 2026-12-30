// Downloads the two free offline models, about 1 GB together. Run: npm run model
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const ABOUT = ["config.json", "preprocessor_config.json", "tokenizer.json", "tokenizer_config.json", "special_tokens_map.json"];
const MODELS = [
  { name: "owlv2-base-patch16-ensemble", from: "Xenova/owlv2-base-patch16-ensemble/resolve/main/", files: [...ABOUT, "onnx/model_quantized.onnx"] },
  { name: "florence-2-large-ft", from: "onnx-community/Florence-2-large-ft/resolve/04ace74913c28d7ec94af32cee5c111a10126b6f/", files: [...ABOUT, "generation_config.json", "processor_config.json", ...["embed_tokens", "encoder_model", "decoder_model_merged", "vision_encoder"].map((f) => `onnx/${f}_quantized.onnx`)] },
];
for (const { name, from, files } of MODELS) for (const f of files) {
  const TO = `models/${name}/`; mkdirSync(`${TO}onnx`, { recursive: true });
  if (existsSync(TO + f)) { console.log("have", f); continue; }
  console.log("getting", name, f);
  const res = await fetch(`https://huggingface.co/${from}${f}`); if (!res.ok) throw new Error(`${f}: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer()), size = Number(res.headers.get("content-length"));
  if (!res.headers.get("content-encoding") && size && size !== data.length) throw new Error(`${f} did not arrive completely. Run this again.`);
  writeFileSync(TO + f, data);
}
console.log("Models ready. Start the app with: npm run local");
