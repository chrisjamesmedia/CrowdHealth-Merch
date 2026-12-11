import { send, readBody, clean, savePreorder, readCatalog, SLUG } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return send(res, 405, { error: "Method not allowed" }); }
  try {
    const b = await readBody(req, 6000);
    if (b.website) return send(res, 200, { ok: true });
    const slug = String(b.slug || ""); const name = clean(b.name, 80); const email = clean(b.email, 120).toLowerCase();
    const qty = Math.max(1, Math.min(50, parseInt(b.quantity, 10) || 1));
    if (!SLUG.test(slug) || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: "Add your name and a valid email." });
    const cat = await readCatalog();
    const item = (cat.listings || []).find((l) => l.id === slug);
    if (!item) return send(res, 404, { error: "That listing is no longer available." });
    const size = clean(b.size, 24);
    if (item.sizes?.length && !item.sizes.includes(size)) return send(res, 400, { error: "Choose a size." });
    const id = await savePreorder({ slug, title: item.title, name, email, size, quantity: qty, note: clean(b.note, 600) });
    return send(res, 200, { ok: true, id });
  } catch (e) { console.error(e); return send(res, 500, { error: "Could not save your request" }); }
}
