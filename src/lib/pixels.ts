import "server-only";

export type Pixels = { data: Buffer; width: number; height: number };
type Edit = { width?: number; height?: number; fit?: "scale-down"; trim?: { left: number; top: number; width: number; height: number } };
type Chain = { transform(e: Edit): Chain; output(o: { format: "image/jpeg"; quality: number }): Promise<{ response(): Response }> };
type Images = { info(s: ReadableStream): Promise<{ format: string; width?: number; height?: number }>; input(s: ReadableStream): Chain };

/** Cloudflare's own image tool. Null everywhere else, where sharp does the work: sharp cannot run on Cloudflare. */
export const cloudflareImages = (): Images | null => (globalThis as unknown as Record<symbol, { env?: { IMAGES?: Images } } | undefined>)[Symbol.for("__cloudflare-context__")]?.env?.IMAGES ?? null;
const stream = (b: Buffer) => new Blob([new Uint8Array(b)]).stream() as ReadableStream;
export const infoOf = (images: Images, b: Buffer) => images.info(stream(b));
export async function edit(images: Images, b: Buffer, steps: Edit[], quality: number): Promise<Pixels> {
  const out = await steps.reduce((c, s) => c.transform(s), images.input(stream(b))).output({ format: "image/jpeg", quality });
  const data = withoutMetadata(Buffer.from(await out.response().arrayBuffer())), { width, height } = await infoOf(images, data);
  if (!width || !height) throw new Error("unsupported");
  return { data, width, height };
}

/** Drops everything in a JPEG that is not picture: EXIF with GPS, XMP, comments. Colour information (ICC, Adobe) stays. */
export function withoutMetadata(jpeg: Buffer): Buffer {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error("not a JPEG");
  const keep = [jpeg.subarray(0, 2)];
  for (let i = 2; i + 4 <= jpeg.length; ) {
    if (jpeg[i] !== 0xff) throw new Error("broken JPEG");
    const mark = jpeg[i + 1];
    if (mark === 0xff) { i++; continue; } // padding
    if (mark === 0xda) { keep.push(jpeg.subarray(i)); return Buffer.concat(keep); } // from here on only picture data
    const end = i + 2 + jpeg.readUInt16BE(i + 2), icc = mark === 0xe2 && jpeg.toString("latin1", i + 4, i + 15) === "ICC_PROFILE";
    if (!((mark >= 0xe1 && mark <= 0xef && mark !== 0xee && !icc) || mark === 0xfe)) keep.push(jpeg.subarray(i, end));
    i = end;
  }
  throw new Error("broken JPEG");
}
