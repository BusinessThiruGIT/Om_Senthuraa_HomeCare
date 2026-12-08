# Om Senthuraa Homecare Products – online store

A complete B2C store for India (INR):

- **Storefront:** a fast static website with Home, Shop, Category, Product, Cart, Checkout, Order confirmation, Order tracking, About, Contact, Policies and FAQ pages.
- **Ordering:** online payment through Razorpay, or WhatsApp order enquiries.
- **Admin:** a secure admin for products, inventory, orders, payments, shipping, customers, coupons, reports, content, settings and users.

| Part | Technology | Where it runs |
|---|---|---|
| `web/` | Next.js 15 (static export), React 19, Tailwind CSS 4, TypeScript | Cloudflare Pages (or any static host) |
| `backend/` | Google Apps Script (JSON API) | Google, under the store owner's account |
| Database | Google Sheets: `OM SENTHURAA – E-COMMERCE MANAGEMENT SYSTEM` | The owner's Google Drive |
| Product photos | Google Drive: one folder per category, one photo per product | Exported to optimised WebP/JPEG at build time |

**Nothing about the business is invented.** Prices, sizes, contact details, GST number, policies, testimonials and ingredients all come from the admin. Pages hide any section whose information has not been entered or approved.

## Quick start (local, no Google account needed)

```powershell
cd backend; npm install; npm test            # 127 automated checks against the real backend code
npm run dev -- --reset --demo                # local API on http://localhost:8787 with clearly labelled TEST prices
```

```powershell
cd web; npm install
copy .env.example .env.local                 # then set NEXT_PUBLIC_DEV_MOCK_PAY=1 for the local payment simulator
npm run dev                                  # http://localhost:3000   (admin: /admin/)
```

Local admin sign-in: `owner@local.dev` / `LocalDevOwner2026`. These only exist in the local simulator, never in Google.

The local API runs the real `.gs` files in Node with simulated Google services (`backend/test/gas-shim.mjs`) and a Razorpay simulator. Data is kept in `backend/test/.devdb.json`. Use `--reset` to start again.

## Folder structure

```
backend/          Apps Script source (*.gs), appsscript.json, deploy.ps1, test/ (shim, tests, dev server)
web/              Next.js site
  scripts/        fetch-catalog.mjs (build-time catalogue), sync-images.mjs (Drive photos to WebP/JPEG)
  src/app/        pages (storefront + /admin)
  src/admin/      admin app modules
  src/components/ shared UI
docs/             guides (see below)
```

## Guides

| Guide | For |
|---|---|
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | First-time setup: Google Sheet, Apps Script, Cloudflare Pages, domain, environments |
| [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) | Running the store day to day |
| [docs/RAZORPAY.md](docs/RAZORPAY.md) | Payment keys, webhook, test cards, going live |
| [docs/WHATSAPP.md](docs/WHATSAPP.md) | WhatsApp ordering and how enquiries become orders |
| [docs/SHIPPING.md](docs/SHIPPING.md) | Delivery charges, PIN code rules, manual shipping and Shiprocket |
| [docs/IMAGES.md](docs/IMAGES.md) | How Drive photos map to products and reach the website |
| [docs/API.md](docs/API.md) | API actions, request format and error codes |
| [docs/BACKUP.md](docs/BACKUP.md) | Backups and recovery |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | What was tested, and what is still blocked |

## Before launch

See the checklist on the admin Dashboard and the "Blocked" section of [docs/TEST_REPORT.md](docs/TEST_REPORT.md). It covers the logo, real prices and sizes, contact details, Razorpay keys, the domain, and a legal review of the policies.
