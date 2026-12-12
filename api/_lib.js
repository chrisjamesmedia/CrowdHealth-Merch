import { put, list, del, get } from "@vercel/blob";

export const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const VISITOR = /^[a-zA-Z0-9_-]{8,64}$/;
export const SLOTS = ["front", "back", "model", "photo4", "photo5", "photo6"];
export const CATALOG = "catalog/listings.json";
export const COLLECTIONS = ["More Health, More Wealth", "Hawk & Eagle", "Family", "Nature & Tree", "Slogans", "Winter", "New Concepts"];

export function send(res, status, data, cache = "no-store") {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.end(JSON.stringify(data));
}

export async function readRaw(req, max) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > max) throw new Error("too large"); chunks.push(c); }
  return Buffer.concat(chunks);
}

export async function readBody(req, max = 400000) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  try { return JSON.parse((await readRaw(req, max)).toString("utf8") || "{}"); } catch { return {}; }
}

export const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
export const newId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);

export async function listAll(prefix) {
  const out = []; let cursor;
  do {
    const r = await list({ prefix, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out;
}

export async function readText(pathname) {
  const r = await get(pathname, { access: "private", useCache: false });
  if (!r || !r.stream) return null;
  return await new Response(r.stream).text();
}

export async function readJsonMany(blobs) {
  const recs = await Promise.all(blobs.map(async (b) => {
    try { return { ...JSON.parse(await readText(b.pathname)), pathname: b.pathname }; } catch { return null; }
  }));
  return recs.filter(Boolean);
}

const putJson = (pathname, data, opts = {}) => put(pathname, JSON.stringify(data), {
  access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", ...opts,
});

export async function readCatalog() {
  try { const t = await readText(CATALOG); if (t) return JSON.parse(t); } catch {}
  return { listings: [], collections: COLLECTIONS, updatedAt: null };
}

export async function writeCatalog(data) {
  const body = { ...data, updatedAt: new Date().toISOString() };
  await putJson(CATALOG, body);
  await putJson("catalog/history/" + body.updatedAt.replace(/[:.]/g, "-") + ".json", body, { addRandomSuffix: true, allowOverwrite: false });
  return body;
}

export async function likeCounts() {
  const counts = {};
  for (const b of await listAll("likes/")) { const slug = b.pathname.split("/")[1]; if (slug) counts[slug] = (counts[slug] || 0) + 1; }
  return counts;
}

export async function commentCounts() {
  const counts = {};
  for (const b of await listAll("comments/")) { const slug = b.pathname.split("/")[1]; if (slug) counts[slug] = (counts[slug] || 0) + 1; }
  return counts;
}

export async function setLike(slug, visitor, on) {
  const pathname = "likes/" + slug + "/" + visitor + ".json";
  if (on) await putJson(pathname, { slug, at: new Date().toISOString() });
  else { try { await del(pathname); } catch {} }
}

export async function hasLike(slug, visitor) {
  const r = await list({ prefix: "likes/" + slug + "/" + visitor + ".json", limit: 1 });
  return r.blobs.length > 0;
}

export async function saveComment(slug, rec) {
  const id = newId();
  const pathname = "comments/" + slug + "/" + Date.now() + "-" + id + ".json";
  await putJson(pathname, { id, slug, ...rec, createdAt: new Date().toISOString() }, { allowOverwrite: false });
  return { id, pathname };
}

export async function readComments(slug) {
  const recs = await readJsonMany(await listAll(slug ? "comments/" + slug + "/" : "comments/"));
  return recs.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

export async function savePreorder(rec) {
  const id = newId();
  const pathname = "preorders/" + Date.now() + "-" + id + ".json";
  await putJson(pathname, { id, ...rec, createdAt: new Date().toISOString() }, { allowOverwrite: false });
  return id;
}

export async function readPreorders() {
  const recs = await readJsonMany(await listAll("preorders/"));
  return recs.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function deletePath(pathname, prefix) {
  if (typeof pathname !== "string" || !pathname.startsWith(prefix) || pathname.includes("..")) return false;
  await del(pathname); return true;
}

export async function purgePrefix(prefix) {
  const blobs = await listAll(prefix);
  for (let i = 0; i < blobs.length; i += 100) await del(blobs.slice(i, i + 100).map((b) => b.url));
  return blobs.length;
}

export function isAdmin(req) {
  const key = process.env.ADMIN_KEY;
  const got = String(req.headers["x-admin-key"] || "");
  if (!key || got.length !== key.length) return false;
  let diff = 0; for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

export function sanitizeListing(l, i) {
  const images = {};
  for (const s of SLOTS) {
    const im = l?.images?.[s];
    if (im && typeof im.src === "string" && im.src.startsWith("/api/media?p=")) images[s] = { src: im.src, thumb: typeof im.thumb === "string" && im.thumb.startsWith("/api/media?p=") ? im.thumb : im.src };
  }
  const id = clean(l?.id, 64).toLowerCase();
  return {
    id: SLUG.test(id) ? id : "listing-" + Date.now().toString(36) + "-" + i,
    title: clean(l?.title, 120) || "Untitled",
    collection: clean(l?.collection, 60) || "New Concepts",
    description: clean(l?.description, 1200),
    sizes: (Array.isArray(l?.sizes) ? l.sizes : String(l?.sizes || "").split(",")).map((s) => clean(s, 24)).filter(Boolean).slice(0, 20),
    price: Number.isFinite(Number(l?.price)) && l?.price !== "" && l?.price !== null ? Math.max(0, Math.min(9999, Number(l.price))) : null,
    note: clean(l?.note, 80),
    color: clean(l?.color, 60),
    visible: l?.visible !== false,
    images,
  };
}

export function publicListing(l) {
  const { id, title, collection, description, sizes, price, note, color, images } = l;
  return { id, title, collection, description, sizes, price, note, color, images };
}
