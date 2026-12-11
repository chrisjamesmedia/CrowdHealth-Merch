import { send, readBody, clean, saveComment, readComments, SLUG } from "./_lib.js";

const ROLES = ["Member", "Team", "Friend", ""];
export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const slug = new URL(req.url, "http://x").searchParams.get("slug") || "";
      if (!SLUG.test(slug)) return send(res, 400, { error: "Bad listing" });
      const list = (await readComments(slug)).map(({ id, name, role, text, createdAt }) => ({ id, name, role, text, createdAt }));
      return send(res, 200, { comments: list });
    }
    if (req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return send(res, 405, { error: "Method not allowed" }); }
    const b = await readBody(req, 6000);
    if (b.website) return send(res, 200, { ok: true });
    const slug = String(b.slug || ""); const name = clean(b.name, 60); const text = clean(b.text, 1000);
    const role = ROLES.includes(b.role) ? b.role : "";
    if (!SLUG.test(slug) || !name || !text) return send(res, 400, { error: "Add your name and a comment." });
    const { id } = await saveComment(slug, { name, role, text });
    return send(res, 200, { ok: true, comment: { id, name, role, text, createdAt: new Date().toISOString() } });
  } catch (e) { console.error(e); return send(res, 500, { error: "Could not post your comment" }); }
}
