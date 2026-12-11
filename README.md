# CrowdHealth Goods

Merch storefront for CrowdHealth members, team, and friends: browse designs, like favorites, comment, and request pre-orders.

- `index.html` + `assets/store.js`: storefront (loads `/api/catalog`). Cards crossfade front → back on hover; the product popup has Front / Back / On Model views, likes, comments, and a pre-order form.
- `admin.html` + `assets/admin.js`: `/admin` editor (needs the `ADMIN_KEY` env var). Add, edit, hide, reorder, and delete listings; drop photos into the Front, Back, and On-Model slots; review likes, comments, and pre-orders; export CSVs or a full `.zip` backup.
- `api/`: Vercel Functions backed by a private Vercel Blob store (`BLOB_READ_WRITE_TOKEN`).

## Storage layout (Vercel Blob)

| Path | What |
|---|---|
| `catalog/listings.json` | Live catalog (order = array order). Every save also writes `catalog/history/<timestamp>.json`. |
| `media/<listing>/<slot>-full\|thumb.*` | Listing photos, served through `/api/media` with long CDN caching. |
| `likes/<listing>/<visitor>.json` | One file per like (1 per browser per listing). |
| `comments/<listing>/<ts>-<id>.json` | One file per comment. |
| `preorders/<ts>-<id>.json` | One file per pre-order request. |

One record per file means simultaneous likes, comments, and pre-orders never overwrite each other.

The original single-file Winter Goods storefront is in this repo's history (commit 5516c4a).
