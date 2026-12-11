# Product photos: how they are stored, and the fallback if that stops fitting

## What the site does today

Both photos of a product live inside the product document in Firestore, as base64
data URLs, under `big` and `small`. There is no Storage bucket, no Cloudinary, no
external provider, and nothing that needs a paid plan.

Compression targets, applied in the browser before anything is written:

| slot | max side | quality | stored target |
|------|----------|---------|---------------|
| big  | 1200 px  | 0.72    | 220 KB       |
| small| 800 px   | 0.70    | 80 KB        |

## The budget

- Firestore allows **1,048,576 bytes per document**.
- Base64 inflates an image by about a third, so 220 KB of JPEG becomes roughly
  293,000 characters, and 80 KB becomes roughly 107,000.
- Two photos at their maximum therefore cost about 400,000 characters, plus a few
  thousand for the product fields. That leaves roughly **2.4x headroom**.
- Measured on a real 48MP photo: big 197 KB (269K chars), small 66 KB (90K chars),
  whole product document 361K characters.

`IMG_BUDGET` in `index.html` is 700,000 characters of image data per document.

## What happens when an old photo is too large

Photos saved before the targets existed can be far bigger. On every save the app
measures the two stored images; if the pair would exceed `IMG_BUDGET` it
re-compresses the *other* photo first (220 KB, then 150 KB, then 100 KB) and only
then the new one. The upload is never rejected because of the other slot, and
nothing has to be deleted by hand.

Measured cases, all saved without manual cleanup:

| case | document size |
|------|---------------|
| two fresh 48MP photos | 361K characters |
| one legacy 888K-char photo + new photo | 389K characters |
| both slots legacy 888K chars each | 432K characters |

## Rules the write path must keep

1. Never write a field whose value is `undefined`. Firestore rejects the whole
   document with `invalid-argument`. Badge positions are optional, so they are
   stripped before writing.
2. Only write the other slot when it was actually re-compressed, so an untouched
   photo is never rewritten.
3. Read and save are separate stages with separate error messages. A save failure
   must never be reported as an unreadable file.

## Fallback: one document per image (not implemented)

If a product ever needs three or more photos, or full-resolution originals, move
images out of the product document:

```
products/{productId}                 // name, brand, price, sizes, colours, thumb refs
products/{productId}/images/{slot}   // { u, w, pos, updatedAt }
```

Why this shape: the grid keeps one cheap read per product, and deleting a product
can cascade to its images.

What it costs:

- the whole image layer rewritten (upload, crop, badge position, delete, import,
  export, and the editor's draft handling);
- new security rules for the subcollection, republished;
- a migration for existing products;
- orphan risk: the client cannot delete across two collections atomically, so a
  failed or interrupted delete leaves image documents behind. A replaced photo
  orphans the old one the same way. Cleanup needs either a delete-then-sweep order
  or a scheduled sweep of image documents whose parent no longer exists.

Not worth doing for twelve products and a handful of users. Worth doing at
hundreds of products, or when a single document can no longer hold the photos that
belong together.

## Next step if the grid is heavy on mobile data

Do not add a provider. Add a small grid thumbnail: a third, much smaller encoding
(for example 400 px, under 30 KB) stored on the product document and used only by
the grid, while the detail view keeps loading `big`. That keeps the grid light
without changing where the images live.
