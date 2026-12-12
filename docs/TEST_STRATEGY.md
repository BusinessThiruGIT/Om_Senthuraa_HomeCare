# Test strategy: Om Senthuraa Homecare store

**Status on 12 Dec 2026:** 138 backend checks pass (`cd backend && npm test`). Every deploy is now gated by those checks plus the TypeScript check (P1, done), and `npm run smoke` checks the live site in 29 read-only checks (P2, done).

## 1. What exists today

| Layer | What | Runs | Strength |
|---|---|---|---|
| Backend integration | `backend/test/run-tests.mjs`: 138 checks through the real `.gs` code on an in-memory Apps Script stand-in (`gas-shim.mjs`) | Manually, about 5 s | Strong on money, stock, auth, payments, WhatsApp, reports |
| Website types | `web`: `npm run typecheck` (`tsc --noEmit`) | Manually | Catches broken props and imports only |
| Website build | `next build` against `test/dev-server.mjs --demo` | Manually, and Cloudflare on push | Catches build-time data and route errors |
| Browser checks | Done by hand in the preview browser per change (desktop 1366 / phone 375, overflow, console, LCP/CLS) | Ad hoc | Good, but not repeatable or recorded |
| Live checks | `curl` status codes after each deploy | Ad hoc | Minimal |

## 2. Risk ranking (what must never break)

1. **Money:** the server computes the total, GST, coupons and shipping; Razorpay is verified. Covered well in the backend.
2. **Stock integrity:** deducted once, reservations, the last-unit race. Covered well in the backend.
3. **Security boundaries:** admin auth and roles, the build token, tracking privacy. Covered in the backend.
4. **The checkout journey in the browser:** cart → quote → order → payment → confirmation. **Not covered.**
5. **Admin workflows in the browser:** edit product → activate → shows in shop; confirm WhatsApp enquiry. **Not covered.**
6. **A deploy that breaks the live site,** for example an empty catalogue at build time, a missing env var or a CSS regression. **Not covered:** nothing gates a deploy.
7. **The stand-in differs from real Apps Script** (LockService, CacheService, UrlFetchApp, MailApp). **Not covered.**
8. **Performance and accessibility on budget phones.** Measured by hand only.

## 3. Gaps and the plan, in priority order

### P1. Gate every deploy: done
`web/package.json`: `build` now runs the backend suite first, then downloads the catalogue, then `tsc --noEmit`, and only then `next build`. A failing check stops the Cloudflare build, and the live site keeps the last good version. No Cloudflare setting changed. Tested: a deliberate type error stopped the build before `next build` ran.
- Optional: a GitHub Actions workflow running the same steps on pull requests, if you start using branches.

### P2. Post-deploy smoke test: done
`npm run smoke -- <site-url>` (`web/scripts/smoke.mjs`): read-only, no secrets, safe against production. Its first live run found that the home page had no canonical link; that is now fixed.

| Check | Example assertion |
|---|---|
| Pages load | `/`, `/shop/`, `/cart/`, `/checkout/`, `/track/`, one `/c/<slug>/`, one `/p/<slug>/` return 200; an unknown path returns the 404 page |
| Catalogue API | `catalog.get` returns `ok`, ≥ 1 category, no keys matching `SECRET|Password|Token|Hash` |
| Data rules | every product with `comingSoon:false` has `price > 0` and `price ≤ mrp`; Drafts have price 0 |
| SEO wiring | `robots.txt` and `sitemap.xml` use `NEXT_PUBLIC_SITE_URL`; canonical tags present |
| Security headers | `_headers` values present (CSP, X-Frame-Options, cache on `/img/*`) |
| Admin closed | an admin action without a token returns `AUTH` |

Run it after each deploy, and optionally daily on a schedule, so you'd notice if Apps Script quota runs out or the Sheet breaks.

### P3. Browser end-to-end journeys (about half a day)
Playwright against the local static build (`oms-static`) plus the demo API (`dev-server --demo`), at a phone viewport (375) and a desktop viewport (1366).

| # | Journey | Key assertions |
|---|---|---|
| E1 | Browse → product → add to cart → cart | Badge count, line total = qty × price, free-delivery bar |
| E2 | Checkout with online payment on (mocked Razorpay) | Server total shown, invalid mobile/PIN errors inline, confirmation page shows order ID |
| E3 | WhatsApp order | `wa.me` link contains every item, qty, price and the reference; no order is created |
| E4 | Track order | Right mobile shows status with masked number; wrong mobile is refused |
| E5 | Admin: sign in → fill price/MRP/pack size → Activate → product appears in shop with price | The exact flow that confused us this week |
| E6 | Admin: confirm a WhatsApp enquiry → order appears, stock drops | |
| E7 | Search and filters | "soap" finds the soaps; the category chip and price filter narrow the list |

Accessibility: run axe on home, shop, product, cart and checkout, with zero serious or critical violations as the target.

### P4. Website unit tests (about 2 hours)
`vitest`, one dev dependency, on pure logic in `web/src/lib` and the cart:
- `format.ts`: `inr()` rounding and the Indian digit grouping (₹1,00,000).
- `images.ts`: `imageFor()` for `drive:`, `https://` and `/path` refs, and a missing manifest entry.
- Cart (`Providers.tsx`): quantity clamps at 1 and at max, merging the same product, surviving a reload (localStorage), dropping products that are no longer active.
- `api.ts`: the request shape (`text/plain`, `requestId` on mutations), and an error maps to a friendly message.

### P5. Real Apps Script smoke test (about 1 hour)
The backend suite runs on the stand-in. Add a `runSmokeTests()` function that you run once in the Apps Script editor against a copy of the Sheet after each backend deploy. It checks LockService, CacheService, MailApp (sends to `ALERT_EMAIL`) and UrlFetchApp to Razorpay test mode. This is read-mostly, and it cleans up its own test rows.

### P6. Payments in Razorpay test mode (manual, once keys exist)
Follow the `docs/RAZORPAY.md` checklist with `rzp_test_` keys: success, failure, delayed capture, a refund from admin, and a webhook replay. Record the results in `TEST_REPORT.md`. Live payments go on only after this passes.

### P7. Performance budget (about 1 hour)
Lighthouse CI on home, shop and product, using the mobile profile:

| Metric | Budget |
|---|---|
| LCP | < 2.5 s |
| CLS | < 0.05 |
| Total blocking time | < 200 ms |
| First-load JS per page | ≤ 130 kB (today 119 kB) |

A change that breaks the budget fails the check. That keeps "cinematic" and "3D" effects honest.

## 4. Coverage targets

| Area | Target |
|---|---|
| Backend money, stock, auth and payment paths | Every scenario in section 2, risks 1–3 (met today); line coverage ≥ 80% on `*Service.gs` via `c8` |
| Website `lib/` and cart logic | ≥ 90% lines |
| Browser journeys | E1–E7 green at phone and desktop sizes |
| Deploys | 100% gated by P1; smoke (P2) after every deploy |

## 5. Not worth testing
Tailwind classes and markup structure, Next.js routing internals, one-off scripts (`build-mock.mjs`), and pixel-perfect visual snapshots (the product photos change too often; P3 and P7 cover the risk instead).

## 6. Suggested order
P1 → P2 → P3 (E1, E3, E5 first) → P4 → P7 → P5 → P6, as soon as the Razorpay test keys exist.
