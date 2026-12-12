# Deployment guide

The store has two parts that are deployed separately:

1. **Apps Script API** (`backend/`) holds the data, the business rules and the payments.
2. **Static website** (`web/`) is built from the API's catalogue and hosted on Cloudflare Pages.

## 0. Check first: can a web app be public on this Google account?

The website calls the Apps Script web app anonymously, so it must be deployed with **Who has access: Anyone**.

- Some Google Workspace organisations block this setting.
- If "Anyone" is not offered when you deploy, use the store owner's **personal Gmail account** for steps 1–3 instead.

## 1. Create the Apps Script project

1. Turn on the Apps Script API: https://script.google.com/home/usersettings
2. Sign clasp in to the store account. This sign-in is kept in `backend/.clasp-auth/` and is never uploaded.
   ```powershell
   cd backend; npm install
   npx clasp -A .clasp-auth/.clasprc.json login
   ```
3. Create the project: `npx clasp -A .clasp-auth/.clasprc.json create --type standalone --title "Om Senthuraa Store API" --rootDir .`
   This writes `.clasp.json`, which is git-ignored.
4. Upload the code: `.\deploy.ps1 -PushOnly`

## 2. Run setup once

In the Apps Script editor, run `setup()` and accept the permissions it asks for. It:

- creates the spreadsheet **OM SENTHURAA – E-COMMERCE MANAGEMENT SYSTEM** with every sheet and column;
- creates the default settings (all business details blank) and the content blocks;
- creates the `OMS Product Uploads` Drive folder and the time triggers:
  - reconcile payments: every 10 minutes
  - publish site if changed: every 15 minutes
  - daily backup
- sets `ENV`, `BUILD_TOKEN` and `RAZORPAY_WEBHOOK_TOKEN` in Script Properties;
- creates the first **Owner** admin with a temporary password, printed in the execution log. You must change it at first sign-in.

Then run `seedFromDrive()`. It creates the 4 categories and 16 **Draft** products from the photo folders. It is safe to run again, because it skips photos it has already imported.

## 3. Deploy the web app

1. In the editor, go to **Deploy → New deployment → Web app**. Set Execute as: **Me**, and Who has access: **Anyone**.
2. Copy the **Deployment ID** into `backend/.deploy.json` as `{ "deploymentId": "AKfy..." }`.
3. The `/exec` URL is the API URL used by the website.
4. From now on, `.\deploy.ps1` runs the tests, uploads the code and updates that same deployment, so the URL never changes.

## 4. Script Properties (secrets)

Go to Apps Script → Project Settings → Script Properties. Secrets are never stored in the sheet or the website.

| Property | Purpose |
|---|---|
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay keys. Use test keys first; see RAZORPAY.md. |
| `RAZORPAY_WEBHOOK_TOKEN` | Created by setup. Part of the webhook URL. |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | Optional. A Shiprocket API user. |
| `DEPLOY_HOOK_URL` | Cloudflare Pages deploy hook (step 5). |
| `BUILD_TOKEN` | Created by setup. Also set it in Cloudflare, so the build can export photos. |
| `SHEET_ID`, `UPLOAD_FOLDER_ID`, `ENV` | Set by setup. |

Run `showConfig()` to check what is set. Secrets are shown only as their last 4 characters.

## 5. Website on Cloudflare (Workers static assets)

The live site is a Cloudflare **Worker** with static assets only (no server code): Worker `om-senthuraa-homecare` (the name in `web/wrangler.jsonc` must match the Worker name in Cloudflare), served at **https://omsenthuraa.in** (custom domain) and https://om-senthuraa-homecare.<subdomain>.workers.dev, built by Workers Builds from the GitHub repository `BusinessThiruGIT/Om_Senthuraa_HomeCare`, branch `main`. `web/wrangler.jsonc` tells it to serve `web/out`; `web/public/_headers` adds the security and cache headers.

1. Workers & Pages → **Create** → import the GitHub repository.
2. Build settings (Settings → Build):
   - Root directory / path: `web`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy` (the project name must match `name` in `wrangler.jsonc`)
3. Build variables:
   - `NEXT_PUBLIC_API_URL`: the `/exec` URL
   - `NEXT_PUBLIC_SITE_URL`: the site's address, `https://omsenthuraa.in` (no trailing slash)
   - `NODE_VERSION`: `22`
   - `BUILD_TOKEN`: the Script Property value, stored as a **secret**.
   - **Never** set `NEXT_PUBLIC_DEV_MOCK_PAY` here.
4. Settings → Builds → **Deploy Hooks**: add a hook for branch `main`. Put its URL in the Script Property `DEPLOY_HOOK_URL` (treat it as a secret: anyone with it can start builds).
   - Product and setting changes set a "site changed" flag. The 15-minute trigger, or **Publish website changes** on the Dashboard, then rebuilds the site.
5. Custom domain: the Worker → Settings → Domains & Routes → **Add custom domain** (the domain must be on Cloudflare). HTTPS is automatic. Then update `NEXT_PUBLIC_SITE_URL` and `SITE_URL` in admin Settings to the same address, and rebuild.

Cloudflare Pages works the same way (output directory `out`, Settings → Builds → Deploy hooks) if you prefer it.

Live prices and stock always come from the API when a page loads. A rebuild is needed only for new or renamed products, photos, and SEO text.

## 6. Environments

| Environment | Apps Script project | Spreadsheet | Razorpay | Website |
|---|---|---|---|---|
| dev | local simulator (`npm run dev`) | `backend/test/.devdb.json` | simulator | `localhost` |
| test | a second project (`.clasp.test.json`, `.deploy.test.json`; run `setup()` there) | its own sheet | **test** keys | Cloudflare preview branch |
| prod | main project | main sheet | **live** keys | production domain |

Deploy the test API with `.\deploy.ps1 -Env test`. Each project has its own Script Properties, so keys never mix.

## 7. After deploying

- Sign in at `https://your-domain/admin/` and change the temporary password.
- Work through the Dashboard checklist: logo, WhatsApp number, contact details, shipping charge, product prices, policies.
- Place a Razorpay **test-mode** order end to end before switching to live keys (RAZORPAY.md).

### Safety checks on every deploy
- **Before the build (automatic):** `npm run build` in `web` runs the 138 backend checks first and the TypeScript check right after downloading the catalogue. If any of them fails, Cloudflare stops the build and the live site keeps the last good version. Nothing needs to change in the Cloudflare settings: the build command stays `npm run build`.
- **After the build goes live (run it yourself):** from `web`, run
  `npm run smoke -- https://omsenthuraa.in`
  It only reads: it loads the main pages, the public catalogue, robots.txt and sitemap.xml, checks the security headers, and confirms the admin API refuses calls without a sign-in. It ends with `ALL PASSED` or a list of failures. It reads the API URL from `.env.local` (`NEXT_PUBLIC_API_URL`), or you can pass `--api=<url>`.
