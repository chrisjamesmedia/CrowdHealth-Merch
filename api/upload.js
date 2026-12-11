import { put } from "@vercel/blob";
import { send, readRaw, isAdmin, SLUG, SLOTS } from "./_lib.js";

export const config = { api: { bodyParser: false } };
const TYPES = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return send(res, 405, { error: "Method not allowed" }); }
  if (!isAdmin(req)) return send(res, 401, { error: "Wrong or missing admin key" });
  try {
    const u = new URL(req.url, "http://x");
    const slug = String(u.searchParams.get("slug") || "").toLowerCase();
    const slot = String(u.searchParams.get("slot") || "");
    const kind = u.searchParams.get("kind") === "thumb" ? "thumb" : "full";
    const type = String(req.headers["content-type"] || "").split(";")[0];
    if (!SLUG.test(slug) || !SLOTS.includes(slot) || !TYPES[type]) return send(res, 400, { error: "Bad listing, slot, or image type" });
    const buf = await readRaw(req, 4300000);
    if (buf.length < 100) return send(res, 400, { error: "Empty file" });
    const b = u.searchParams.get("name") === "hero"
      ? await put("media/site/hero." + TYPES[type], buf, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: type })
      : await put("media/" + slug + "/" + slot + "-" + kind + "." + TYPES[type], buf, { access: "private", addRandomSuffix: true, contentType: type });
    return send(res, 200, { ok: true, src: "/api/media?p=" + encodeURIComponent(b.pathname) });
  } catch (e) { console.error(e); return send(res, String(e.message).includes("too large") ? 413 : 500, { error: "Upload failed" }); }
}
