# Product images

## Source: Google Drive

The photos are in the Drive folder **OM Senthuraa** in the store account's own Drive (ID `1Esm36wn_jid3Dvuzk8hVVA6QRDER8iIQ`, set as `DRIVE_ROOT_FOLDER_ID` in `ProductService.gs`). Products detected on 8 Dec 2026 (30 photos, 4 group shots, 26 products):

| Folder (becomes the category) | Photos (one product each) | Group shot (category / hero image, not a product) |
|---|---|---|
| Agarbatti | Jasmine, Black Forest, Sandal, Rose, Lavender, Pineapple, Dheep Cone (Saambarani), Panja Kavya Vilakku | `03 - All Flavours.jpg` |
| Soap | Potato with Aloevera, Beet Root with Rose, Grape Wine Soap, Honey with Lemon, Vetiver, (Pure Herbal) Rose and Honey | `herbal soaps.jpg`, `All Soaps.jpg` |
| Herbal | Herbal Wonder Oil, Herbal Shampoo | – |
| Home Products | Fabric Whitener, Dish Wash Gel, Soap Oil, Phenyl, Toilet Liquid, Fabric Conditioner, Washing Liquid, Floor Cleaner | `Home Care Products ( All ).jpg` |

`seedFromDrive()` creates one **Draft** product per photo:

- The product name comes from the file name, with numbering and the extension removed.
- The category comes from the folder.
- The photo reference is stored as `drive:<fileId>` in `Products.Image_URL`, and the file ID in `Source_Ref`, which stops duplicates on re-runs.
- It also supports a sub-folder per product: every photo in that sub-folder becomes the product's gallery.
- Group shots, matched by name ("All flavours", "herbal soaps."), become category images.

The original files are never changed or moved.

## Getting photos onto the website

Drive files are not made public. Instead, the website build exports them:

1. `web/scripts/sync-images.mjs` calls the API action `build.imageExport`. This is protected by `BUILD_TOKEN`.
2. Apps Script reads each referenced file's 1600 px Drive thumbnail with its own sign-in.
3. `sharp` writes WebP and JPEG copies at 400, 800 and 1600 px to `web/public/img/d/`, plus `src/data/images.json`.
4. Pages use `<picture>` with `srcset` and lazy loading. Photos already exported are skipped on the next build.

Photos uploaded in the admin are stored in the store's Drive folder **OMS Product Uploads**. They appear on the website after the next publish.

Until a photo is exported (for example in local development, or before `BUILD_TOKEN` is set in Cloudflare), the site shows a plain "photo coming soon" placeholder with the product name. It never uses a stock photo.

## Logo

No logo file was found in Drive. Upload one and put its link (`https://...` or `/path`) in Settings → `LOGO_URL`. Until then the header shows the business name as text.
