import "server-only";
import sharp from "sharp";
import { claudeSize } from "./boxes";
import type { Img } from "./ai";
import type { Box } from "./types";

const LIMIT = 50_000_000; // pixels; stops decompression bombs
/** Decodes and re-encodes: proves it is an image, fixes rotation and drops all metadata, GPS included. */
export async function cleanPhoto(input: Buffer, edge = 2048): Promise<Img> {
  const meta = await sharp(input, { limitInputPixels: LIMIT }).metadata();
  if (!["jpeg", "png", "webp"].includes(meta.format ?? "")) throw new Error("unsupported");
  const first = await sharp(input, { limitInputPixels: LIMIT }).rotate().resize(edge, edge, { fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const [w, h] = claudeSize(first.info.width, first.info.height);
  const { data, info } = await sharp(first.data).resize(w, h, { fit: "fill" }).flatten({ background: "#fff" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
export async function crop(img: Img, b: Box): Promise<Img> {
  const m = Math.max(b.w * img.width, b.h * img.height) * 0.2;
  const left = Math.max(0, Math.floor(b.x * img.width - m)), top = Math.max(0, Math.floor(b.y * img.height - m));
  const width = Math.max(1, Math.min(img.width - left, Math.ceil(b.w * img.width + 2 * m))), height = Math.max(1, Math.min(img.height - top, Math.ceil(b.h * img.height + 2 * m)));
  const { data, info } = await sharp(img.data).extract({ left, top, width, height }).resize(768, 768, { fit: "inside" }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
