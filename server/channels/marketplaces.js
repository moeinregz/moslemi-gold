import { randomUUID } from "node:crypto";
import { getById } from "../catalog.js";
import { now, raw } from "../db.js";
import { siteUrl } from "../config.js";

export const MARKETPLACES = { digikala: "دیجی‌کالا", snappmarket: "اسنپ‌مارکت" };

function config(platform) {
  const name = platform.toUpperCase();
  const url = URL.parse(process.env[name + "_BRIDGE_URL"] || "");
  const token = process.env[name + "_BRIDGE_TOKEN"]?.trim();
  return url?.protocol === "https:" && !url.username && !url.password && token ? { url, token } : null;
}

export const configured = (platform) => !!config(platform);

export async function publishProduct(platform, id) {
  const target = config(platform);
  if (!target) return { ok: false, message: "آدرس HTTPS و توکن رابط فروشنده را تنظیم کنید." };
  const base = URL.parse(siteUrl());
  if (!base || base.protocol !== "https:" || base.username || base.password) {
    return { ok: false, message: "دامنهٔ عمومی HTTPS فروشگاه را در SITE_URL تنظیم کنید." };
  }

  const field = `marketplace_listings.${platform}`;
  const lockField = `marketplace_locks.${platform}`;
  const token = randomUUID();
  const products = raw();
  const locked = await products.findOneAndUpdate({
    t: "product", id, $or: [{ [lockField]: { $exists: false } }, { [lockField + ".until"]: { $lt: new Date() } }],
  }, {
    $set: { [lockField]: { token, until: new Date(Date.now() + 60_000) } },
  });
  if (!locked) return { ok: false, message: "محصول پیدا نشد یا ارسال قبلی هنوز در حال انجام است." };

  const previous = locked.marketplace_listings?.[platform];
  let listing;
  try {
    const product = await getById(id);
    if (!product) throw new Error("محصول پیدا نشد.");
    const response = await fetch(target.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${target.token}`, "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        id: String(id), sku: product.sku || String(id), title: product.title, category: product.category_name,
        description: product.description || product.short_desc, shortDescription: product.short_desc,
        price: product.price, oldPrice: product.old_price, currency: "IRT",
        stock: locked.active ? product.stock : 0, active: !!locked.active, weight: product.weight, karat: product.karat,
        guarantee: product.guarantee, specs: product.specs,
        images: product.images.map((image) => new URL(image.url, base).href),
        url: new URL(`/product/${encodeURIComponent(product.slug)}`, base).href,
        externalId: previous?.externalId ?? null,
      }),
    }).catch(() => null);
    if (!response) throw new Error("ارتباط با رابط بازارگاه برقرار نشد.");
    if (!response.ok) throw new Error(`رابط بازارگاه خطای HTTP ${response.status} برگرداند.`);
    const data = await response.json().catch(() => null);
    const externalId = ["number", "string"].includes(typeof data?.externalId) ? String(data.externalId).trim() : "";
    if (data?.ok !== true || !externalId || externalId.length > 200) {
      throw new Error("رابط بازارگاه شناسهٔ معتبر پذیرش محصول را برنگرداند.");
    }
    listing = { ok: true, externalId, message: "رابط بازارگاه اطلاعات محصول را دریافت کرد.", at: now() };
  } catch (error) {
    listing = { ...previous, ok: false, message: error.message, at: now() };
  }
  await products.updateOne({ t: "product", id, [lockField + ".token"]: token }, {
    $set: { [field]: listing }, $unset: { [lockField]: "" },
  });
  return listing;
}
