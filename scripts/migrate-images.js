import fs from "node:fs/promises";
import path from "node:path";
import { initDb, closeDb, many, update, UPLOAD_DIR } from "../server/db.js";
import { imageType, MAX_IMAGE_BYTES } from "../server/images.js";

let migrated = 0;
let skipped = 0;
try {
  await initDb();
  const images = await many("image", { bytes: { $exists: false } }, { projection: { id: 1, filename: 1 } });
  for (const { id, filename } of images) {
    const bytes = filename && path.basename(filename) === filename
      ? await fs.readFile(path.join(UPLOAD_DIR, filename)).catch((error) => {
        if (error.code === "ENOENT") return null;
        throw error;
      })
      : null;
    const mime = bytes && imageType(bytes);
    if (!mime || bytes.length > MAX_IMAGE_BYTES) {
      console.error("تصویر پیدا نشد، معتبر نیست یا بیش از ۴ مگابایت است:", filename);
      skipped++;
      continue;
    }
    const result = await update("image", { id, bytes: { $exists: false } }, { $set: { bytes, mime } });
    migrated += result.modifiedCount;
  }
  console.log(`تصاویر منتقل‌شده: ${migrated}، نیازمند بررسی: ${skipped}`);
  if (skipped) process.exitCode = 1;
} finally {
  await closeDb();
}
