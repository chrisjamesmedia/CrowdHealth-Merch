(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "ch-goods-admin-key";
  const SLOTS = ["front","back","model","photo4","photo5","photo6"]; const photos=l=>SLOTS.filter(s=>l.images?.[s]); let uploading=false, photoDirty=false;
  let key = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || "";
  let listings = [], collections = [], counts = { likes: {}, comments: {} }, selId = null, feedback = null, saving = false;

  const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2400); };
  async function api(path, opts = {}) {
    const r = await fetch(path, { ...opts, headers: { "x-admin-key": key, ...(opts.body && !(opts.body instanceof Blob) ? { "content-type": "application/json" } : {}), ...(opts.headers || {}) } });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { signOut(); throw new Error("Admin key rejected"); }
    if (!r.ok) throw new Error(d.error || "Request failed (" + r.status + ")");
    return d;
  }

  // ---------- auth ----------
  async function signIn(k) {
    key = k;
    const r = await fetch("/api/admin?action=check", { headers: { "x-admin-key": k } });
    if (!r.ok) throw new Error("That key did not work.");
    localStorage.setItem(KEY, k);
    $("#login").hidden = true; $("#app").hidden = false; $("#tabs").hidden = false; $("#head-actions").hidden = false;
    await loadAll();
  }
  function signOut() { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); key = ""; location.reload(); }
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault(); const st = $("#login-status"); st.className = "status"; st.textContent = "Checking…";
    try { await signIn(new FormData(e.target).get("key").trim()); } catch (err) { st.className = "status err"; st.textContent = err.message; }
  });
  $("#logout").addEventListener("click", signOut);

  // ---------- data ----------
  async function loadAll() {
    const [cat, fb] = await Promise.all([api("/api/admin?action=catalog"), api("/api/admin?action=feedback")]);
    listings = cat.listings || []; collections = cat.collections || [];
    feedback = fb; counts.likes = fb.likes || {}; counts.comments = {};
    for (const c of fb.comments || []) counts.comments[c.slug] = (counts.comments[c.slug] || 0) + 1;
    renderList(); renderEditor(); renderFeedback();
  }
  async function publish(msg = "Saved & live") {
    if (saving) return; saving = true; setStatus("Saving…");
    try { const d = await api("/api/admin?action=save", { method: "POST", body: JSON.stringify({ collections, listings }) }); setStatus("Live · saved " + new Date(d.updatedAt).toLocaleTimeString(), "ok"); toast(msg); }
    catch (e) { setStatus(e.message, "err"); toast("Save failed: " + e.message); throw e; }
    finally { saving = false; }
  }
  const setStatus = (t, cls = "") => { const s = $("#save-status"); if (s) { s.className = "status " + cls; s.textContent = t; } };
  const thumbOf = (l) => (l.images?.[photos(l)[0]] || {}).thumb || "";
  const sel = () => listings.find((l) => l.id === selId);

  // ---------- list ----------
  function renderList() {
    const q = ($("#filter").value || "").toLowerCase();
    $("#list-count").textContent = "(" + listings.filter((l) => l.visible !== false).length + " live · " + listings.length + " total)";
    $("#list").innerHTML = listings.map((l, i) => ({ l, i })).filter(({ l }) => !q || (l.title + " " + l.collection).toLowerCase().includes(q)).map(({ l, i }) =>
      '<li class="row' + (l.id === selId ? " sel" : "") + (l.visible === false ? " hidden-item" : "") + '" data-id="' + esc(l.id) + '">' +
      (thumbOf(l) ? '<img src="' + esc(thumbOf(l)) + '" alt="" loading="lazy">' : '<div class="ph"></div>') +
      "<div><b>" + esc(l.title) + (l.visible === false ? '<span class="badge">Hidden</span>' : "") + "</b><small>" + esc(l.collection) + " · ♥ " + (counts.likes[l.id] || 0) + " · 💬 " + (counts.comments[l.id] || 0) + "</small></div>" +
      '<div class="updown"><button type="button" data-move="-1" aria-label="Move up" ' + (i === 0 ? "disabled" : "") + '>▲</button><button type="button" data-move="1" aria-label="Move down" ' + (i === listings.length - 1 ? "disabled" : "") + ">▼</button></div></li>").join("");
  }
  $("#filter").addEventListener("input", renderList);
  $("#list").addEventListener("click", async (e) => {
    if(uploading || saving) return; const row = e.target.closest(".row"); if (!row) return;
    const mv = e.target.closest("[data-move]");
    if (mv) { if(dirty()){toast("Save your listing first");return;}
      const i = listings.findIndex((l) => l.id === row.dataset.id), j = i + Number(mv.dataset.move);
      if (j < 0 || j >= listings.length) return;
      [listings[i], listings[j]] = [listings[j], listings[i]]; renderList();
      try { await publish("Order saved"); } catch {}
      return;
    }
    if (dirty()) {toast("Save your listing before switching");return;}
    photoDirty=false; selId = row.dataset.id; renderList(); renderEditor();
  });
  $("#reset-catalog").addEventListener("click",async()=>{if(uploading||saving||dirty()){toast("Finish editing first");return;}if(!confirm("Hide all listings except the first 3 with photos? Existing listings and feedback are preserved."))return;const old=listings.map(l=>l.visible);let n=0;for(const l of listings)l.visible=photos(l).length>0&&n++<3;try{await publish("Starter catalog saved");}catch{listings.forEach((l,i)=>l.visible=old[i]);}renderList();renderEditor();});
  $("#new-btn").addEventListener("click", () => {
    if (dirty()) {toast("Save your listing first");return;}
    if(uploading || saving) return; photoDirty=false; const id = "listing-" + Date.now().toString(36);
    listings.unshift({ id, title: "", collection: collections[0] || "New Concepts", description: "", sizes: ["S", "M", "L", "XL", "XXL"], price: null, note: "", color: "", visible: true, images: {} });
    selId = id; renderList(); renderEditor(); $("#f-title")?.select();
    setStatus("New listing — add photos, choose a section, then publish");
  });

  // ---------- editor ----------
  let snapshot = "";
  const formVals = () => { const f = $("#ed-form"); if (!f) return null; const d = Object.fromEntries(new FormData(f)); d.visible = $("#f-visible").checked; return JSON.stringify(d); };
  const dirty = () => { const v = formVals(); return photoDirty || (v !== null && v !== snapshot); };
  function renderEditor() {
    const l = sel(); const ed = $("#editor");
    if (!l) { ed.innerHTML = '<div class="empty-state"><h2>Pick a listing to edit</h2><p class="muted">Or create a new one with + New Listing. Changes go live as soon as you save.</p></div>'; return; }
    const colOpts = [...new Set([...collections, l.collection])].map((c) => "<option" + (c === l.collection ? " selected" : "") + ">" + esc(c) + "</option>").join("");
    ed.innerHTML =
      '<div class="ed-head"><h2>' + esc(l.title) + '</h2><a class="ghost small" href="/#' + esc(l.id) + '" target="_blank" rel="noopener">Preview ↗</a></div>' +
      '<form id="ed-form" class="fields" autocomplete="off">' +
      '<label class="full">Title<input id="f-title" name="title" maxlength="120" required value="' + esc(l.title) + '"></label>' +
      '<label>Section<select name="collection">' + colOpts + '<option value="__new">+ New collection…</option></select></label>' +
      '<label>Color (optional)<input name="color" maxlength="60" value="' + esc(l.color) + '" placeholder="Forest / Oat"></label>' +
      '<label>Price (optional, USD)<input name="price" type="number" min="0" step="1" value="' + esc(l.price ?? "") + '" placeholder="35"></label>' +
      '<label>Price note (optional)<input name="note" maxlength="80" value="' + esc(l.note) + '" placeholder="Sample price"></label>' +
      '<label class="full">Sizes (comma separated; leave blank for one-size)<input name="sizes" value="' + esc((l.sizes || []).join(", ")) + '" placeholder="S, M, L, XL, XXL  or  S/M, L/XL, XL/2XL"></label>' +
      '<label class="full">Description (optional)<textarea name="description" maxlength="1200">' + esc(l.description) + "</textarea></label>" +
      '<label class="toggle"><input type="checkbox" id="f-visible"' + (l.visible !== false ? " checked" : "") + "> Visible on the store <span class=\"muted\">(uncheck to hide)</span></label>" +
      "</form>" +
      '<section class="photo-panel"><h3>Photos</h3><p class="muted">Choose or drop 2–3 photos together. The first is the cover. Up to 6 photos.</p><div class="photo-grid">' + photos(l).map((slot,i) => '<div class="photo-tile"><img src="' + esc(l.images[slot].thumb || l.images[slot].src) + '" alt="Photo ' + (i+1) + '"><div class="photo-actions"><span>' + (i===0?'Cover':'Photo '+(i+1)) + '</span>' + (i?'<button type="button" data-cover="'+slot+'">Make cover</button>':'') + '<button type="button" data-remove="'+slot+'">Remove</button></div></div>').join("") + '</div><button type="button" class="photo-add" id="photo-add" '+(photos(l).length>=6?'disabled':'')+'>+ Add photos</button><input id="photo-files" type="file" accept="image/*" multiple hidden><p id="photo-status" class="status" aria-live="polite"></p></section>' +
      '<div class="savebar"><p class="status" id="save-status"></p><button type="button" class="danger" id="delete-btn">Delete listing</button><button type="button" class="primary" id="save-btn">Save &amp; publish</button></div>';
    snapshot = formVals(); const panel=$(".photo-panel"); if(panel) ed.insertBefore(panel,$("#ed-form"));
  }
  const applyForm = () => {
    const l = sel(); const f = $("#ed-form"); if (!l || !f) return;
    const d = Object.fromEntries(new FormData(f));
    l.title = d.title.trim(); l.collection = d.collection; l.color = d.color.trim(); l.note = d.note.trim();
    l.price = d.price === "" ? null : Number(d.price); l.description = d.description.trim();
    l.sizes = d.sizes.split(",").map((s) => s.trim()).filter(Boolean); l.visible = $("#f-visible").checked;
  };
  const editor = $("#editor");
  editor.addEventListener("change", (e) => {
    if (e.target.name === "collection" && e.target.value === "__new") {
      const name = (prompt("New collection name") || "").trim();
      if (name) { if (!collections.includes(name)) collections.push(name); const o = document.createElement("option"); o.textContent = name; e.target.insertBefore(o, e.target.lastElementChild); e.target.value = name; }
      else e.target.value = sel().collection;
    }
  });
  editor.addEventListener("click", async (e) => {
    if(uploading || saving) return; if (e.target.id === "save-btn") { if(!$("#ed-form").reportValidity())return; if(!photos(sel()).length){toast("Add at least one photo");return;} applyForm(); try { await publish(); photoDirty=false; snapshot = formVals(); renderList(); $(".ed-head h2").textContent = sel().title; } catch {} return; }
    if (e.target.id === "delete-btn") {
      const l = sel(); if (!confirm('Delete "' + l.title + '"? This removes it from the store, along with its photos, likes, and comments.')) return;
      listings = listings.filter((x) => x.id !== l.id); selId = null;
      try { await publish("Listing deleted"); api("/api/admin?action=purge-listing", { method: "POST", body: JSON.stringify({ slug: l.id }) }).catch(() => {}); } catch {}
      renderList(); renderEditor(); return;
    }
    if(e.target.id==="photo-add") $("#photo-files").click();
    const rm=e.target.closest("[data-remove]"),cv=e.target.closest("[data-cover]");
    if(rm||cv){applyForm();const l=sel(),chosen=rm?.dataset.remove||cv.dataset.cover;const next=photos(l).filter(x=>x!==chosen).map(x=>l.images[x]);if(cv)next.unshift(l.images[chosen]);l.images=Object.fromEntries(next.map((im,i)=>[SLOTS[i],im]));photoDirty=true;renderEditor();renderList();}
  });
  editor.addEventListener("change",e=>{if(e.target.id==="photo-files")uploadMany([...e.target.files]);});
  editor.addEventListener("dragover",e=>{if(e.target.closest(".photo-panel"))e.preventDefault();});
  editor.addEventListener("drop",e=>{if(e.target.closest(".photo-panel")){e.preventDefault();uploadMany([...e.dataTransfer.files]);}});
  async function uploadMany(files){
    if(uploading||saving||!sel())return;const l=sel();applyForm();uploading=true;$("#save-btn").disabled=true;$("#photo-add").disabled=true;$("#ed-form").inert=true;let errors=[];
    try{for(const file of files){const slot=SLOTS.find(s=>!l.images?.[s]);if(!slot){errors.push("Maximum 6 photos");break;}$("#photo-status").textContent="Uploading "+file.name+"…";try{await upload(slot,file);photoDirty=true;}catch(e){errors.push(file.name+": "+e.message);}}}
    finally{uploading=false;renderEditor();renderList();$("#photo-status").textContent=errors.join(" · ")||"Photos ready. Save & publish when finished.";}
  }

  // ---------- image processing ----------
  async function loadImage(file) {
    if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch {} }
    return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file is not a readable image")); i.src = URL.createObjectURL(file); });
  }
  function bgColor(img) {
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const pts = [[2, 2], [img.width - 3, 2], [2, img.height - 3], [img.width - 3, img.height - 3]].map(([a, b]) => x.getImageData(a, b, 1, 1).data);
    return "rgb(" + [0, 1, 2].map((k) => pts.map((p) => p[k]).sort((a, b) => a - b)[1]).join(",") + ")";
  }
  async function render45(img, W, bg, q) {
    const H = Math.round(W * 1.25), c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
    x.fillStyle = bg; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = "high";
    const r = Math.min(W / img.width, H / img.height), w = Math.round(img.width * r), h = Math.round(img.height * r);
    x.drawImage(img, Math.round((W - w) / 2), Math.round((H - h) / 2), w, h);
    let b = await new Promise((res) => c.toBlob(res, "image/webp", q));
    if (!b || b.type !== "image/webp") b = await new Promise((res) => c.toBlob(res, "image/jpeg", q));
    return b;
  }
  async function upload(slot,file){
    const l=sel(),img=await loadImage(file);
    try{const encode=async(max,q)=>{const scale=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality="high";x.drawImage(img,0,0,c.width,c.height);let b=await new Promise(r=>c.toBlob(r,"image/webp",q));if(!b||b.type!=="image/webp")b=await new Promise(r=>c.toBlob(r,"image/jpeg",q));if(!b)throw Error("Unable to encode");return b;};
    let full=await encode(2400,.88);if(full.size>4000000)full=await encode(1800,.78);if(full.size>4000000)throw Error("Image too large");const thumb=await encode(640,.82);
    const up=(b,kind)=>api("/api/upload?slug="+encodeURIComponent(l.id)+"&slot="+slot+"&kind="+kind,{method:"POST",body:b,headers:{"content-type":b.type}});
    const [a,t]=await Promise.all([up(full,"full"),up(thumb,"thumb")]);l.images=l.images||{};l.images[slot]={src:a.src,thumb:t.src};
    }finally{img.close?.();}
  }

  // ---------- feedback ----------
  function renderFeedback() {
    if (!feedback) return;
    const title = (id) => (listings.find((l) => l.id === id) || feedback.listings.find((l) => l.id === id) || { title: id }).title;
    const rows = listings.map((l) => ({ l, n: counts.likes[l.id] || 0, c: counts.comments[l.id] || 0, p: (feedback.preorders || []).filter((p) => p.slug === l.id).reduce((s, p) => s + (p.quantity || 1), 0) })).sort((a, b) => b.n - a.n || b.p - a.p);
    const max = Math.max(1, ...rows.map((r) => r.n));
    $("#leaderboard").innerHTML = "<tr><th></th><th>Design</th><th>♥</th><th>💬</th><th>Pre-orders</th></tr>" + rows.map((r) => '<tr><td><img src="' + esc(thumbOf(r.l)) + '" alt=""></td><td>' + esc(r.l.title) + (r.l.visible === false ? '<span class="badge">Hidden</span>' : "") + '<div class="bar" style="width:' + Math.round((r.n / max) * 100) + '%"></div></td><td>' + r.n + "</td><td>" + r.c + "</td><td>" + r.p + "</td></tr>").join("");
    const po = feedback.preorders || [];
    $("#po-count").textContent = "(" + po.length + ")";
    $("#preorders").innerHTML = po.length ? "<tr><th>When</th><th>Design</th><th>Size</th><th>Qty</th><th>Name / Email</th><th>Note</th><th></th></tr>" + po.map((p) => "<tr><td>" + new Date(p.createdAt).toLocaleDateString() + "</td><td>" + esc(p.title || title(p.slug)) + "</td><td>" + esc(p.size || "—") + "</td><td>" + p.quantity + "</td><td>" + esc(p.name) + "<br><small>" + esc(p.email) + "</small></td><td>" + esc(p.note) + '</td><td><button class="ghost small" data-del-po="' + esc(p.pathname) + '">Delete</button></td></tr>').join("") : '<tr><td class="muted">No pre-order requests yet.</td></tr>';
    const cm = [...(feedback.comments || [])].reverse();
    $("#c-count").textContent = "(" + cm.length + ")";
    $("#comments-admin").innerHTML = cm.length ? cm.map((c) => '<div class="c-item"><div><small>' + esc(title(c.slug)) + " · " + new Date(c.createdAt).toLocaleString() + "</small><br><b>" + esc(c.name) + "</b>" + (c.role ? ' <span class="badge">' + esc(c.role) + "</span>" : "") + "<p>" + esc(c.text) + '</p></div><div><button class="ghost small" data-del-c="' + esc(c.pathname) + '">Delete comment</button></div></div>').join("") : '<p class="muted">No comments yet.</p>';
  }
  $("#tab-feedback").addEventListener("click", async (e) => {
    const dc = e.target.closest("[data-del-c]"), dp = e.target.closest("[data-del-po]"), csv = e.target.closest("[data-csv]");
    if (dc && confirm("Delete this comment?")) { await api("/api/admin?action=delete-comment", { method: "POST", body: JSON.stringify({ pathname: dc.dataset.delC }) }); toast("Comment deleted"); await loadAll(); }
    if (dp && confirm("Delete this pre-order request?")) { await api("/api/admin?action=delete-preorder", { method: "POST", body: JSON.stringify({ pathname: dp.dataset.delPo }) }); toast("Pre-order deleted"); await loadAll(); }
    if (csv) downloadCsv(csv.dataset.csv);
  });
  const csvCell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(",")).join("\n");
  function csvFor(kind) {
    if (kind === "likes") return toCsv([["id", "title", "collection", "visible", "likes", "comments"], ...listings.map((l) => [l.id, l.title, l.collection, l.visible !== false, counts.likes[l.id] || 0, counts.comments[l.id] || 0])]);
    if (kind === "preorders") return toCsv([["created_at", "listing_id", "title", "size", "quantity", "name", "email", "note"], ...(feedback.preorders || []).map((p) => [p.createdAt, p.slug, p.title, p.size, p.quantity, p.name, p.email, p.note])]);
    if (kind === "comments") return toCsv([["created_at", "listing_id", "name", "role", "comment"], ...(feedback.comments || []).map((c) => [c.createdAt, c.slug, c.name, c.role, c.text])]);
    return toCsv([["position", "id", "title", "collection", "visible", "price", "price_note", "color", "sizes", "description", "front", "back", "model"], ...listings.map((l, i) => [i + 1, l.id, l.title, l.collection, l.visible !== false, l.price ?? "", l.note, l.color, (l.sizes || []).join(" | "), l.description, l.images?.front ? l.id + "/front" : "", l.images?.back ? l.id + "/back" : "", l.images?.model ? l.id + "/model" : ""])]);
  }
  function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-");
  function downloadCsv(kind) { save(new Blob([csvFor(kind)], { type: "text/csv" }), "crowdhealth-goods-" + kind + "-" + stamp() + ".csv"); }

  // ---------- backup ----------
  const loadZip = () => window.JSZip ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"; s.onload = res; s.onerror = () => rej(new Error("Could not load the zip library")); document.head.append(s); });
  async function exportBackup() {
    const btn = $("#export-btn"); btn.disabled = true; const label = btn.textContent;
    try {
      btn.textContent = "Preparing…"; await loadZip(); await loadAll();
      const zip = new JSZip(); const root = zip.folder("crowdhealth-goods-backup-" + stamp());
      root.file("catalog.json", JSON.stringify({ exportedAt: new Date().toISOString(), collections, listings }, null, 2));
      root.file("catalog.csv", csvFor("catalog"));
      root.file("feedback/likes.csv", csvFor("likes")); root.file("feedback/comments.csv", csvFor("comments")); root.file("feedback/preorders.csv", csvFor("preorders"));
      const jobs = []; for (const l of listings) for (const s of ["front", "back", "model"]) if (l.images?.[s]) jobs.push([l, s]);
      let done = 0;
      for (let i = 0; i < jobs.length; i += 6) {
        await Promise.all(jobs.slice(i, i + 6).map(async ([l, s]) => {
          const r = await fetch(l.images[s].src); if (!r.ok) return; const b = await r.blob();
          root.file(l.id + "/" + s + "." + (b.type.includes("png") ? "png" : b.type.includes("jpeg") ? "jpg" : "webp"), b);
          btn.textContent = "Images " + (++done) + "/" + jobs.length;
        }));
      }
      btn.textContent = "Zipping…";
      save(await zip.generateAsync({ type: "blob" }), "crowdhealth-goods-backup-" + stamp() + ".zip"); toast("Backup downloaded");
    } catch (e) { toast("Backup failed: " + e.message); }
    finally { btn.disabled = false; btn.textContent = label; }
  }
  $("#export-btn").addEventListener("click", exportBackup);

  // ---------- tabs ----------
  $("#tabs").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-tab]"); if (!b) return;
    for (const x of $("#tabs").children) x.setAttribute("aria-pressed", String(x === b));
    $("#tab-listings").hidden = b.dataset.tab !== "listings"; $("#tab-feedback").hidden = b.dataset.tab !== "feedback";
    if (b.dataset.tab === "feedback") { try { await loadAll(); } catch {} }
  });
  window.addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
  if (key) signIn(key).catch(() => { $("#login").hidden = false; });
})();
