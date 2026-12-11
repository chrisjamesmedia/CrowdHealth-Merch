import { send, readBody, isAdmin, readCatalog, writeCatalog, likeCounts, readComments, readPreorders, deletePath, purgePrefix, sanitizeListing, SLUG, COLLECTIONS } from "./_lib.js";

export default async function handler(req, res) {
  if (!isAdmin(req)) return send(res, 401, { error: "Wrong or missing admin key" });
  const action = new URL(req.url, "http://x").searchParams.get("action") || "";
  try {
    if (req.method === "GET" && action === "check") return send(res, 200, { ok: true });
    if (req.method === "GET" && action === "catalog") {
      const cat = await readCatalog();
      return send(res, 200, { ...cat, collections: cat.collections || COLLECTIONS });
    }
    if (req.method === "GET" && action === "feedback") {
      const [cat, likes, comments, preorders] = await Promise.all([readCatalog(), likeCounts(), readComments(), readPreorders()]);
      return send(res, 200, { listings: (cat.listings || []).map(({ id, title, collection, visible, images }) => ({ id, title, collection, visible, thumb: images?.front?.thumb || images?.back?.thumb || images?.model?.thumb || "" })), likes, comments, preorders });
    }
    if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
    const b = await readBody(req, 900000);
    if (action === "save") {
      if (!Array.isArray(b.listings)) return send(res, 400, { error: "Missing listings" });
      const seen = new Set(); const listings = [];
      b.listings.slice(0, 500).forEach((l, i) => { const s = sanitizeListing(l, i); if (!seen.has(s.id)) { seen.add(s.id); listings.push(s); } });
      const collections = Array.isArray(b.collections) && b.collections.length ? b.collections.map((c) => String(c).slice(0, 60)).slice(0, 30) : COLLECTIONS;
      const saved = await writeCatalog({ collections, listings });
      return send(res, 200, { ok: true, updatedAt: saved.updatedAt, count: listings.length });
    }
    if (action === "delete-comment") return send(res, 200, { ok: await deletePath(b.pathname, "comments/") });
    if (action === "delete-preorder") return send(res, 200, { ok: await deletePath(b.pathname, "preorders/") });
    if (action === "purge-listing") {
      const slug = String(b.slug || "");
      if (!SLUG.test(slug)) return send(res, 400, { error: "Bad listing" });
      const n = (await purgePrefix("media/" + slug + "/")) + (await purgePrefix("likes/" + slug + "/")) + (await purgePrefix("comments/" + slug + "/"));
      return send(res, 200, { ok: true, removed: n });
    }
    return send(res, 400, { error: "Unknown action" });
  } catch (e) { console.error(e); return send(res, 500, { error: "Admin request failed" }); }
}
