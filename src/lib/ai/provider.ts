import "server-only";
import type { z } from "zod";
import type { Box } from "../types";

export type Img = { data: Buffer; width: number; height: number };
export type Part = string | Img;
/** What a vision model must offer. Add a provider by implementing this and listing it in index.ts. */
export interface Provider {
  /** Tells the model which box format to use; toBox reads that same format back. */
  boxFormat: string;
  toBox(raw: number[], img: Img): Box | null;
  ask<T>(schema: z.ZodType<T>, system: string, parts: Part[], effort: "low" | "medium"): Promise<T>;
}
export class AiError extends Error {
  constructor(public code: "config" | "busy" | "limit" | "refused" | "bad_output", detail?: string) { super(detail ?? code); }
}
