import { ApiError, GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { toBox } from "../boxes";
import { AiError, type Provider } from "./provider";

export function geminiProvider(model = "gemini-3.8-flash"): Provider {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return {
    boxFormat: "Every box_2d is [ymin, xmin, ymax, xmax] normalized to 0-1000.",
    toBox: (b) => (b.length === 4 ? toBox(b[1], b[0], b[3], b[2], 1000, 1000) : null),
    async ask(schema, system, parts) {
      let text: string | undefined;
      try {
        const res = await ai.models.generateContent({
          model,
          contents: parts.map((p) => (typeof p === "string" ? { text: p } : { inlineData: { mimeType: "image/jpeg", data: p.data.toString("base64") } })),
          config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(schema), abortSignal: AbortSignal.timeout(55_000) },
        });
        text = res.text;
      } catch (e) {
        if (e instanceof ApiError && [400, 401, 403, 404].includes(e.status)) throw new AiError("config", e.message);
        throw new AiError("busy", e instanceof Error ? e.message : undefined);
      }
      if (!text) throw new AiError("refused");
      try { return schema.parse(JSON.parse(text)); } catch { throw new AiError("bad_output"); }
    },
  };
}
