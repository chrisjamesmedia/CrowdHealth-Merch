(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (p) => (p == null ? "" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(p));
  const LIKED_KEY = "ch-goods-liked-v1", VISITOR_KEY = "ch-goods-visitor-v1";
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  let visitor = store.get(VISITOR_KEY, "");
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitor)) { visitor = "v" + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : Math.random().toString(36).slice(2) + Date.now().toString(36)); store.set(VISITOR_KEY, visitor); }
  let liked = new Set(store.get(LIKED_KEY, []));
  const RECENT_KEY = "ch-goods-recent-v1";
  const recent = store.get(RECENT_KEY, {});
  const remember = (id, field, n) => { recent[id] = { ...(recent[id] || {}), [field]: n, at: Date.now() }; store.set(RECENT_KEY, recent); };
  let catalog = [], collections = [], collection = "All", onlyLiked = false, active = null, view = "front";
  const dialog = $("#product-dialog");

  const toast = (msg) => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2200); };
  const photoSlots=l=>["front","back","model","photo4","photo5","photo6"].filter(s=>l.images?.[s]); const firstImg=l=>l.images?.[photoSlots(l)[0]];
  const heart = (on) => (on ? "♥" : "♡");

  async function load() {
    try {
      const r = await fetch("/api/catalog", { headers: { accept: "application/json" } });
      if (!r.ok) throw new Error();
      const data = await r.json();
      catalog = data.listings.filter((l) => firstImg(l));
      for (const l of catalog) { const r = recent[l.id]; if (r && Date.now() - r.at < 120000) { if (r.likes != null) l.likes = r.likes; if (r.comments != null) l.comments = Math.max(l.comments, r.comments); } }
      collections = data.collections || [];
      renderFilters(); render();
      const hash = decodeURIComponent(location.hash.slice(1));
      const fromHash = catalog.find((l) => l.id === hash);
      if (fromHash) open(fromHash);
    } catch { $("#products").innerHTML = '<p class="empty">The collection could not load. Refresh to try again.</p>'; }
  }

  function renderFilters() {
    const present = new Set(catalog.map((l) => l.collection));
    const names = ["All", ...collections.filter((c) => present.has(c)), ...[...present].filter((c) => !collections.includes(c))];
    $("#filters").innerHTML = names.map((n) => '<button type="button" data-collection="' + esc(n) + '" aria-pressed="' + (n === collection) + '">' + esc(n) + "</button>").join("");
  }

  function render() {
    let items = catalog.filter((l) => (collection === "All" || l.collection === collection) && (!onlyLiked || liked.has(l.id)));
    const sort = $("#sort").value;
    if (sort === "liked") items = [...items].sort((a, b) => b.likes - a.likes);
    if (sort === "low") items = [...items].sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9));
    if (sort === "high") items = [...items].sort((a, b) => (b.price ?? -1) - (a.price ?? -1));
    if (sort === "az") items = [...items].sort((a, b) => a.title.localeCompare(b.title));
    for (const b of $("#filters").children) b.setAttribute("aria-pressed", String(b.dataset.collection === collection));
    $("#result-count").textContent = items.length + (items.length === 1 ? " design" : " designs");
    $("#liked-count").textContent = catalog.filter((l) => liked.has(l.id)).length;
    $("#liked-toggle").setAttribute("aria-pressed", String(onlyLiked));
    $("#products").innerHTML = items.map(card).join("") || '<p class="empty">' + (onlyLiked ? "Tap ♡ on a design to save it here." : "Nothing here yet.") + "</p>";
  }

  function card(l) {
    const f = firstImg(l), b = l.images.front && l.images.back ? l.images.back : null, on = liked.has(l.id);
    return '<article class="product-card">' +
      '<button type="button" class="heart" data-like="' + esc(l.id) + '" aria-pressed="' + on + '" aria-label="' + (on ? "Unlike " : "Like ") + esc(l.title) + '">' + heart(on) + "</button>" +
      '<button type="button" class="open" data-product="' + esc(l.id) + '" aria-label="View ' + esc(l.title) + '">' +
      '<div class="card-image' + (b ? " has-back" : "") + '"><img class="front" src="' + esc(f.thumb) + '" alt="" width="480" height="600" loading="lazy" decoding="async">' +
      (b ? '<img class="back" src="' + esc(b.thumb) + '" alt="" width="480" height="600" loading="lazy" decoding="async"><span class="card-pill">More photos</span>' : "") + "</div>" +
      '<div class="card-title"><h3>' + esc(l.title) + "</h3><strong>" + money(l.price) + "</strong></div>" +
      '<p class="color">' + esc(l.color) + (l.color ? " · " : "") + esc(l.collection) + "</p>" +
      '<p class="meta"><span>' + heart(on) + " " + l.likes + "</span>" + (l.comments ? "<span>💬 " + l.comments + "</span>" : "") + "</p>" +
      "</button></article>";
  }

  async function toggleLike(id) {
    const l = catalog.find((x) => x.id === id); if (!l) return;
    const on = !liked.has(id);
    on ? liked.add(id) : liked.delete(id); l.likes = Math.max(0, l.likes + (on ? 1 : -1)); store.set(LIKED_KEY, [...liked]);
    render(); if (active?.id === id) renderLike();
    try {
      const r = await fetch("/api/likes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug: id, visitor, liked: on }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error);
      l.likes = d.likes; remember(id, "likes", d.likes); render(); if (active?.id === id) renderLike();
    } catch { on ? liked.delete(id) : liked.add(id); l.likes = Math.max(0, l.likes + (on ? -1 : 1)); store.set(LIKED_KEY, [...liked]); render(); if (active?.id === id) renderLike(); toast("Could not save your like. Try again."); }
  }

  function renderLike() {
    const btn = $("#like-btn"); if (!btn || !active) return;
    const on = liked.has(active.id);
    btn.setAttribute("aria-pressed", String(on));
    btn.innerHTML = '<span aria-hidden="true">' + heart(on) + "</span> " + (on ? "Liked" : "Like") + " · " + active.likes;
  }

  function setView(v) {
    view = v; const im = active.images[v]; if (!im) return;
    const main = $("#main-img"); main.src = im.src; main.alt = active.title + " · " + ("photo " + (photoSlots(active).indexOf(v)+1));
    for (const b of document.querySelectorAll(".views button")) b.setAttribute("aria-pressed", String(b.dataset.view === v));
  }

  function open(l) {
    active = l;
    const slots = photoSlots(l);
    const start = slots[0];
    const label = { front: "Front", back: "Back", model: "On Model" };
    const sizes = l.sizes?.length ? '<label>Size<select name="size" required><option value="">Select</option>' + l.sizes.map((s) => "<option>" + esc(s) + "</option>").join("") + "</select></label>" : "";
    $("#product-content").innerHTML =
      '<article class="product-detail">' +
      '<form method="dialog" style="z-index:3"><button class="close" aria-label="Close product">×</button></form>' +
      '<div class="gallery"><img id="main-img" class="main" src="" alt="">' +
      (slots.length > 1 ? '<div class="views" role="group" aria-label="Views">' + slots.map((s,i) => '<button type="button" data-view="' + s + '" aria-label="Photo '+(i+1)+'"><img src="'+esc(l.images[s].thumb||l.images[s].src)+'" alt=""></button>').join("") + "</div>" : "") + "</div>" +
      '<div class="product-info">' +
      '<p class="tag">' + esc(l.collection) + '</p><h2 id="product-title">' + esc(l.title) + "</h2>" +
      '<p class="price">' + money(l.price) + (l.note ? "<small>" + esc(l.note) + "</small>" : "") + "</p>" +
      '<p class="desc">' + esc(l.description) + "</p>" + (l.color ? '<p class="color">' + esc(l.color) + "</p>" : "") +
      '<div class="like-row"><button type="button" class="like-btn" id="like-btn"></button></div>' +
      '<div class="section"><h3>Request a pre-order</h3><p class="hint">No payment now. We will email you if this design goes into production.</p>' +
      '<form class="form" id="preorder-form"><div class="two">' + sizes + '<label>Quantity<input name="quantity" type="number" min="1" max="50" value="1" required></label></div>' +
      '<div class="two"><label>Name<input name="name" autocomplete="name" maxlength="80" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120" required></label></div>' +
      '<label>Note (optional)<textarea name="note" maxlength="600" placeholder="Color, fit, or anything else"></textarea></label>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button class="primary">Request pre-order</button><p class="status" id="preorder-status" aria-live="polite"></p></form></div>' +
      '<div class="section"><h3>Comments</h3><div class="comments" id="comments"><p class="hint">Loading comments…</p></div>' +
      '<form class="form" id="comment-form"><div class="two"><label>Name<input name="name" maxlength="60" required></label>' +
      '<label>Role (optional)<select name="role"><option value="">Choose</option><option>Member</option><option>Team</option><option>Friend</option></select></label></div>' +
      '<label>Comment<textarea name="text" maxlength="1000" required placeholder="What do you like? What would you change?"></textarea></label>' +
      '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<button class="primary">Post comment</button><p class="status" id="comment-status" aria-live="polite"></p></form></div>' +
      "</div></article>";
    setView(start); renderLike();
    if (!dialog.open) dialog.showModal();
    history.replaceState(null, "", "#" + l.id);
    loadComments(l.id);
  }

  async function loadComments(id) {
    try {
      const r = await fetch("/api/comments?slug=" + encodeURIComponent(id)); const d = await r.json();
      if (active?.id !== id) return; renderComments(d.comments || []);
    } catch { const el = $("#comments"); if (el) el.innerHTML = '<p class="hint">Comments could not load.</p>'; }
  }
  function renderComments(list) {
    const el = $("#comments"); if (!el) return;
    el.innerHTML = list.length ? list.map((c) => '<div class="comment"><b>' + esc(c.name) + "</b>" + (c.role ? "<span>" + esc(c.role) + "</span>" : "") + "<span>" + new Date(c.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) + "</span><p>" + esc(c.text) + "</p></div>").join("") : '<p class="hint">No comments yet. Be the first.</p>';
    el.dataset.n = list.length; el._list = list;
  }

  async function submit(form, url, statusEl, extra, done) {
    const btn = form.querySelector(".primary"); const st = $(statusEl);
    const body = Object.fromEntries(new FormData(form)); Object.assign(body, extra);
    btn.disabled = true; st.className = "status"; st.textContent = "Sending…";
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || "Something went wrong.");
      done(d, body); form.reset();
    } catch (e) { st.className = "status err"; st.textContent = e.message || "Something went wrong."; }
    finally { btn.disabled = false; }
  }

  $("#filters").addEventListener("click", (e) => { const b = e.target.closest("[data-collection]"); if (!b) return; collection = b.dataset.collection; onlyLiked = false; render(); });
  $("#sort").addEventListener("change", render);
  $("#liked-toggle").addEventListener("click", () => { onlyLiked = !onlyLiked; if (onlyLiked) collection = "All"; render(); $("#collection").scrollIntoView({ behavior: "smooth" }); });
  $("#products").addEventListener("click", (e) => {
    const lk = e.target.closest("[data-like]"); if (lk) return toggleLike(lk.dataset.like);
    const b = e.target.closest("[data-product]"); if (b) open(catalog.find((l) => l.id === b.dataset.product));
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) return dialog.close();
    const v = e.target.closest("[data-view]"); if (v) return setView(v.dataset.view);
    if (e.target.closest("#like-btn")) toggleLike(active.id);
  });
  dialog.addEventListener("close", () => { active = null; history.replaceState(null, "", location.pathname + location.search); });
  dialog.addEventListener("submit", (e) => {
    if (e.target.id === "preorder-form") {
      e.preventDefault();
      submit(e.target, "/api/preorders", "#preorder-status", { slug: active.id }, () => { const st = $("#preorder-status"); st.className = "status ok"; st.textContent = "Request received. Thank you!"; toast("Pre-order request sent"); });
    } else if (e.target.id === "comment-form") {
      e.preventDefault();
      const id = active.id;
      submit(e.target, "/api/comments", "#comment-status", { slug: id }, (d) => {
        const el = $("#comments"); renderComments([...(el?._list || []), d.comment]);
        const l = catalog.find((x) => x.id === id); if (l) { l.comments++; remember(id, "comments", l.comments); render(); }
        const st = $("#comment-status"); st.className = "status ok"; st.textContent = "Posted.";
      });
    }
  });
  load();
})();
