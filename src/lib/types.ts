export type Lang = "hi" | "en" | "hinglish";
/** What the app writes: English, or Hindi in English letters. Hindi script ("hi") is only used for speaking and for understanding. */
export type Written = "en" | "hinglish";
export type LangSetting = Lang | "auto";
export type Box = { x: number; y: number; w: number; h: number };
export type Phrase = { en: string; hi: string; hinglish: string };
export type Container = { id: string; name: string };
export type Space = { id: string; owner_id: string; container_id: string; name: string; kind: string; created_at: string };
export type Angle = "front" | "left" | "right" | "up" | "down";
export type Photo = { id: string; space_id: string; owner_id: string; path: string; width: number; height: number; taken_at: string; status: "pending" | "analyzing" | "ready" | "failed"; error: string | null; angle: Angle | null };
export type Detection = Box & {
  id: string; photo_id: string; space_id: string; label: string; label_hi: string; synonyms: string[]; appearance: string;
  area: Phrase | null; area_box: Box | null; spot: Phrase | null; confidence: number; source: "ai" | "manual"; seen_at: string;
};
export type Item = { id: string; name: string; carry: boolean };
export type Sighting = { item_id: string; detection_id: string; status: "confirmed" | "pending" | "rejected"; score: number };
export type SpaceLink = { from_space: string; to_space: string; hint: string };
export type Match = {
  detection: Detection; space: string; itemId: string | null; itemName: string | null;
  photo: { id: string; url: string | null; width: number; height: number };
  answer: string; speech: string;
};
