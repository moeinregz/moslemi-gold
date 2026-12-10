import fs from "node:fs/promises";
import path from "node:path";
import { one, UPLOAD_DIR } from "./db.js";

export const IMAGE_TYPES = {
  "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif",
};
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(PNG)) return "image/png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "image/gif";
  return null;
}

export async function readImage(filename) {
  if (!filename || path.basename(filename) !== filename) return null;
  const image = await one("image", { filename }, { projection: { bytes: 1, mime: 1 }, promoteBuffers: true });
  if (image?.bytes && Buffer.isBuffer(image.bytes) && Object.hasOwn(IMAGE_TYPES, image.mime)) {
    return { bytes: image.bytes, mime: image.mime };
  }
  if (process.env.VERCEL) return null;
  const bytes = await fs.readFile(path.join(UPLOAD_DIR, filename)).catch((error) => {
    if (error.code === "ENOENT" || error.code === "EISDIR") return null;
    throw error;
  });
  const mime = bytes && imageType(bytes);
  return mime ? { bytes, mime } : null;
}

export async function deleteLegacyImage(filename) {
  if (process.env.VERCEL || path.basename(filename) !== filename) return;
  await fs.rm(path.join(UPLOAD_DIR, filename), { force: true });
}
