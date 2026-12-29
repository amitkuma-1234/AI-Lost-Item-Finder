import type { Detection } from "./types";
import { concept, words } from "./words";

export type Verdict = { same: "yes" | "no" | "unsure"; confidence: number };
const kind = (d: Pick<Detection, "label">) => words(d.label).map(concept).pop();

/** Things in a new photo that could be the named item: same kind, and not already someone else. */
export const candidates = (last: Detection, fresh: Detection[], taken: Set<string>) => fresh.filter((d) => !taken.has(d.id) && kind(d) === kind(last));

/**
 * Moves an item on its own only for a single, confident "yes". Two likely matches, or any doubt,
 * become a question for the user.
 */
export function decide(results: { id: string; verdict: Verdict }[]): { link: string | null; ask: { id: string; score: number }[] } {
  const maybe = results.filter((r) => r.verdict.same !== "no");
  const sure = maybe.filter((r) => r.verdict.same === "yes" && r.verdict.confidence >= 0.85);
  if (sure.length === 1 && maybe.length === 1) return { link: sure[0].id, ask: [] };
  return { link: null, ask: maybe.map((r) => ({ id: r.id, score: r.verdict.confidence })) };
}
