import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { toBox } from "../boxes";
import { AiError, type Provider } from "./provider";

// Both have a free tier, each with its own daily limit. When one is busy or used up, the other is asked.
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export function geminiProvider(model?: string, pause = 2000): Provider {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }), models = model ? [model] : MODELS;
  return {
    boxFormat: "Every box_2d is [ymin, xmin, ymax, xmax] normalized to 0-1000.",
    toBox: (b) => (b.length === 4 ? toBox(b[1], b[0], b[3], b[2], 1000, 1000) : null),
    async ask(schema, system, parts, effort) {
      const contents = parts.map((p) => (typeof p === "string" ? { text: p } : { inlineData: { mimeType: "image/jpeg", data: p.data.toString("base64") } }));
      const until = Date.now() + (effort === "medium" ? 90_000 : 40_000), used = new Set<string>(); let problem = "";
      for (let turn = 0; ; turn++) {
        const open = models.filter((m) => !used.has(m)), left = until - Date.now();
        if (!open.length) throw new AiError("limit", problem);
        if (left < 5000 || turn > 7) throw new AiError("busy", problem);
        let text: string | undefined;
        try {
          const res = await ai.models.generateContent({
            model: open[turn % open.length], contents,
            config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(schema), abortSignal: AbortSignal.timeout(Math.min(left, effort === "medium" ? 45_000 : 20_000)) },
          });
          text = res.text;
        } catch (e) {
          problem = e instanceof Error ? e.message.slice(0, 300) : "";
          if (e instanceof ApiError && [400, 401, 403, 404].includes(e.status)) throw new AiError("config", problem);
          if (e instanceof ApiError && e.status === 429 && /per ?day/i.test(e.message)) used.add(open[turn % open.length]);
          else if (turn % open.length === open.length - 1) await wait(pause); // every model has been tried: a short rest
          continue;
        }
        if (!text) throw new AiError("refused");
        try { return schema.parse(JSON.parse(text)); } catch { throw new AiError("bad_output"); }
      }
    },
  };
}
