import { send, readBody, setLike, hasLike, likeCounts, SLUG, VISITOR } from "./_lib.js";

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const u = new URL(req.url, "http://x"); const slug = u.searchParams.get("slug") || ""; const visitor = u.searchParams.get("visitor") || "";
      if (!SLUG.test(slug)) return send(res, 400, { error: "Bad listing" });
      const counts = await likeCounts();
      return send(res, 200, { slug, likes: counts[slug] || 0, liked: VISITOR.test(visitor) ? await hasLike(slug, visitor) : false });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return send(res, 405, { error: "Method not allowed" }); }
    const b = await readBody(req, 2000);
    const slug = String(b.slug || ""), visitor = String(b.visitor || "");
    if (!SLUG.test(slug) || !VISITOR.test(visitor)) return send(res, 400, { error: "Bad request" });
    await setLike(slug, visitor, b.liked !== false);
    const counts = await likeCounts();
    return send(res, 200, { ok: true, slug, liked: b.liked !== false, likes: counts[slug] || 0 });
  } catch (e) { console.error(e); return send(res, 500, { error: "Could not save your like" }); }
}
