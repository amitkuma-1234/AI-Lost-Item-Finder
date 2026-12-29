import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { toBox } from "../boxes";
import { AiError, type Provider } from "./provider";

export function anthropicProvider(model = "claude-opus-5-6"): Provider {
  const client = new Anthropic({ timeout: 55_000, maxRetries: 1 });
  return {
    // Claude is accurate with absolute pixels and poor with 0-1000 coordinates.
    boxFormat: "Every box_2d is [x1, y1, x2, y2] in absolute pixels of the image, origin at the top left.",
    toBox: (b, img) => (b.length === 4 ? toBox(b[0], b[1], b[2], b[3], img.width, img.height) : null),
    async ask(schema, system, parts, effort) {
      try {
        const res = await client.beta.messages.parse({
          model, max_tokens: 16000, system,
          // If a safety filter declines, the API retries on a fallback model. Haiku has no such fallback.
          ...(!model.includes("haiku") && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
          output_config: { effort, format: betaZodOutputFormat(schema) },
          messages: [{ role: "user", content: parts.map((p) => typeof p === "string" ? { type: "text" as const, text: p } : {
            type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: p.data.toString("base64") },
            // An unnoticed resize would shift every box, so make it an error instead.
            transformations: { oversized_image: "error" as const },
          }) }],
        });
        if (res.stop_reason === "refusal") throw new AiError("refused");
        if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new AiError("bad_output", String(res.stop_reason));
        return res.parsed_output;
      } catch (e) {
        if (e instanceof AiError) throw e;
        if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) throw new AiError("config", e.message);
        if (e instanceof Anthropic.BadRequestError) throw new AiError("config", e.message);
        if (e instanceof Anthropic.APIError) throw new AiError("busy", e.message);
        throw new AiError("bad_output", e instanceof Error ? e.message : undefined);
      }
    },
  };
}
