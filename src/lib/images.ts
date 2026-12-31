import "server-only";
import { claudeSize } from "./boxes";
import type { Img } from "./ai";
import { cloudflareImages, edit, infoOf } from "./pixels";
import type { Box } from "./types";

const LIMIT = 50_000_000; // pixels; stops decompression bombs
/** Decodes and re-encodes: proves it is an image, fixes rotation and drops all metadata, GPS included. */
export async function cleanPhoto(input: Buffer, edge = 2048): Promise<Img> {
  const cloud = cloudflareImages();
  if (cloud) {
    const { format, width = 0, height = 0 } = await infoOf(cloud, input);
    if (!["image/jpeg", "image/png", "image/webp"].includes(format) || !width || !height || width * height > LIMIT) throw new Error("unsupported");
    const k = Math.min(1, edge / Math.max(width, height)), [w, h] = claudeSize(Math.round(width * k), Math.round(height * k));
    return edit(cloud, input, [{ width: w, height: h, fit: "scale-down" }], 84);
  }
  const { default: sharp } = await import("sharp"), meta = await sharp(input, { limitInputPixels: LIMIT }).metadata();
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
  const cloud = cloudflareImages();
  if (cloud) return edit(cloud, img.data, [{ trim: { left, top, width, height } }, { width: 768, height: 768, fit: "scale-down" }], 88);
  const { default: sharp } = await import("sharp"), { data, info } = await sharp(img.data).extract({ left, top, width, height }).resize(768, 768, { fit: "inside" }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
