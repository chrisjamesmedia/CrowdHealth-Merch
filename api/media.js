import { get } from "@vercel/blob";

export default async function handler(req, res) {
  const p = new URL(req.url, "http://x").searchParams.get("p") || "";
  if (!/^media\/[a-z0-9-]+\/[a-zA-Z0-9._-]+$/.test(p)) { res.statusCode = 400; return res.end("Bad path"); }
  try {
    const r = await get(p, { access: "private" });
    if (!r || !r.stream) { res.statusCode = 404; return res.end("Not found"); }
    const buf = Buffer.from(await new Response(r.stream).arrayBuffer());
    res.statusCode = 200;
    res.setHeader("Content-Type", r.blob?.contentType || "image/webp");
    res.setHeader("Cache-Control", p.startsWith("media/site/") ? "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" : "public, max-age=31536000, s-maxage=31536000, immutable");
    res.end(buf);
  } catch (e) { console.error(e); res.statusCode = 404; res.setHeader("Cache-Control", "no-store"); res.end("Not found"); }
}
