import { send, readCatalog, likeCounts, commentCounts, publicListing, COLLECTIONS } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(res, 405, { error: "Method not allowed" }); }
  try {
    const [cat, likes, comments] = await Promise.all([readCatalog(), likeCounts(), commentCounts()]);
    const listings = (cat.listings || []).filter((l) => l.visible !== false).map((l) => ({ ...publicListing(l), likes: likes[l.id] || 0, comments: comments[l.id] || 0 }));
    return send(res, 200, { collections: cat.collections || COLLECTIONS, listings, updatedAt: cat.updatedAt }, "public, max-age=0, s-maxage=15, stale-while-revalidate=60");
  } catch (e) { console.error(e); return send(res, 500, { error: "Could not load the catalog" }); }
}

