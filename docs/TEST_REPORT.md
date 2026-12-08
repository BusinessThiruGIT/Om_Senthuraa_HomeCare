# Test report

Date: 8 Dec 2026. Results are only listed as passed where a test was actually run.

## 1. Backend automated tests: **127 passed, 0 failed**

Command: `cd backend; npm test`. The real `.gs` files run in Node against simulated Google services: Sheets, Cache, Lock, Properties, Mail and UrlFetch. Razorpay is simulated with the real HMAC-SHA256 signature scheme.

| Area | What is covered (all passed) |
|---|---|
| Setup and seed | 11 required sheets created; business details left blank; 4 categories and 16 Draft products from the real Drive folder layout; group shots used as category images; seed safe to re-run |
| Admin security | No session, forged token and wrong role all refused on the server; temporary password must be changed; lockout after 5 failures; a deactivated user is signed out at once; requestId required on writes; audit log; owner cannot lock themselves out |
| Catalogue and pricing | Server ignores browser prices; discount % calculated on the server; no secret or admin fields in the public catalogue; duplicate SKU and price above MRP refused; incomplete products cannot be activated |
| Tax, shipping and coupons | GST inclusive and exclusive; flat and free shipping; percent and flat coupons with max cap, minimum order and expiry; discount spread across lines to the paisa; PIN allow list, deny list and local-only products |
| Checkout and Razorpay | Invalid mobile or PIN refused; prices changed between cart and checkout; duplicate requestId; amount in paise; stock held, not deducted, until paid; invalid signature refused; payment re-fetched and amount checked; duplicate verifies and webhooks deduct stock **once**; webhook with wrong token ignored; second payment flagged for refund |
| Concurrency | Two buyers for the last unit: exactly one succeeds; a busy lock returns BUSY with no partial write |
| Payment edge cases | Delayed capture confirmed later by webhook; failed payment; unpaid order auto-cancelled and its hold released; late payment revived when stock allows; amount mismatch put On Hold |
| Orders, refunds and shipping | Status transition rules; cancel restores stock once; Refunded needs a recorded refund; refund capped at the amount paid; Razorpay refund; manual courier and tracking shown to customer; delivery moves the order status |
| Reports and dashboard | All 10 report types; daily totals match confirmed orders; CSV export with formula-injection guard; dashboard metrics; best sellers only from real sales |
| WhatsApp | Hidden until the number is set; 91 prefix added; message lists items, SKU, size, quantity, prices and reference; enquiry moves no stock; admin confirmation creates the order and deducts stock; cannot confirm twice; over-stock refused |
| Robustness | Email failure never undoes a paid order; contact form honeypot and timing check; tracking rate limit; build endpoints need BUILD_TOKEN; image export limited to the store's own files; unapproved content hidden; errors return a reference, never a stack trace |

## 2. Website build: **passed**

- `npx tsc --noEmit`: no type errors.
- `npm run build`: static export of 42 pages, including 16 product pages, 4 category pages, 5 policy pages, `sitemap.xml` and `robots.txt`. Built against the local API with clearly labelled test data.
- Each product page contains a title, meta description, canonical link, Open Graph tags, and `Product` and `Organization` JSON-LD with INR price and availability.

## 3. Browser walkthrough (built-in browser, local API with test data): **passed**

| Step | Result |
|---|---|
| Home, Shop (filters, sort), Product page | Pages render at desktop width. Test prices, MRP, discount and stock badges come from the API. No console errors. |
| Add to cart, Buy Now, Checkout | Empty form shows field errors. The server quote shows items ₹160, delivery ₹60, total ₹220, and the free-delivery gap. |
| Pay (local Razorpay simulator) | Order OS2600001 created, payment signature verified on the server, confirmation page shows "Payment: Paid", cart cleared |
| Track order at mobile width (375 px) | Wrong mobile refused. Correct mobile shows progress; the mobile is masked and the street address hidden. |
| WhatsApp enquiry | Message lists 2 items with quantities, unit prices and line totals, the items total, "please confirm" for delivery, enquiry reference ENQ2600001 and the customer request |
| Admin | Sign-in; dashboard with setup checklist and sales; order detail shows "signature verified"; status changed to Processing; product editor opens |
| Static export served from `out/` | Pages hydrate; cart re-checks with the server; no console errors |

Bugs found and fixed during the walkthrough:

- Tailwind 4 rejected `@apply btn` inside other component classes, so no styles loaded. The button styles were moved to a shared selector.
- Admin deep links, such as `#orders/<id>`, did nothing after a fresh sign-in because the hash listener was only added when a session already existed.

## 3b. Live deployment (8–9 Dec 2026): **passed**

| Check | Result |
|---|---|
| Apps Script project "Om Senthuraa Store API" under thirunavukkarasu11022024@gmail.com (personal Gmail) | Created, code pushed with deploy.ps1 (tests run first), web app version 3 |
| `setup()` | Spreadsheet and "OMS Product Uploads" folder created under the store account |
| `seedFromDrive()` from the store-owned photo folder | 4 categories, 26 Draft products (30 photos, 4 group shots used as category images); confirmed in the admin |
| Anonymous access to the web app (`/exec`) | GET and POST return 200; a browser request from another origin works |
| Admin sign-in against the live API | Owner signed in and changed the temporary password |

Lesson learned: the first 403 "Access denied" was **not** a Workspace policy. The store's permissions had not been approved by the owner. Running `setup()` as the owner (with every permission ticked) fixed it.
## 4. Not tested: blocked by missing credentials or information

| Item | Why blocked | What is needed |
|---|---|---|
| Real product photos on the website | Needs the deployed API plus `BUILD_TOKEN` | Steps 1–5 of DEPLOYMENT.md |
| **Razorpay test mode against Razorpay's servers** | No test keys | `rzp_test_` keys, then the RAZORPAY.md checklist |
| Razorpay live payments | No live keys and no KYC | After test mode passes |
| Shiprocket | No account | Optional: API user credentials |
| Email delivery through Gmail (MailApp) | Simulated only | Set `ALERT_EMAIL` after deploying and place a test order |
| Cloudflare Pages build, deploy hook and domain | No account or domain | Cloudflare account and domain |
| Lighthouse scores | Needs the production URL with real photos | Run after deployment |

## 5. Missing business information (nothing was invented)

- Logo file
- MRP, selling price, package size, SKU, GST rate and HSN code for all 16 products
- Ingredients, usage and safety text, taken from the labels
- Phone, WhatsApp Business number, email, address, business hours, GSTIN and map
- Shipping charge, free-delivery threshold and serviceable PIN codes
- Courier rules for liquids: oil, shampoo, dish wash gel, fabric whitener
- About text, testimonials and offers. These sections stay hidden until approved.
- **Legal review of the 5 policies and the FAQ** before approving them
