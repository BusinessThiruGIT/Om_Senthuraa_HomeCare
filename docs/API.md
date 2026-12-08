# API reference

There is one endpoint: the Apps Script web app `/exec` URL.

## Request

`POST` with `Content-Type: text/plain;charset=utf-8`. This makes it a simple CORS request with no preflight.

```json
{ "action": "checkout.quote", "payload": { }, "token": "<admin session, admin actions only>", "requestId": "<uuid, required for writes>" }
```

## Response

```json
{ "ok": true, "data": { } }
{ "ok": false, "error": { "code": "PRICE_CHANGED", "message": "Human-readable text", "...": "extra fields" } }
```

- `requestId` makes writes safe to retry. The same id returns the first result for 15 minutes and never runs twice.
- `GET ?action=catalog` returns the cached public catalogue.
- `POST ?hook=razorpay&key=<token>` is the Razorpay webhook (see RAZORPAY.md).

## Public actions

| Action | Payload | Returns |
|---|---|---|
| `catalog.get` | – | settings (public keys only), categories, active products, content, states, features |
| `product.live` | `{ ids }` | current price and stock for products |
| `cart.validate` | `{ items:[{productId, quantity}] }` | lines with issues, subtotal |
| `checkout.quote` | `{ items, couponCode?, pin? }` | full server quote: lines, discount, shipping, tax, total, issues, online status |
| `pin.check` | `{ pin, items? }` | whether the PIN code is serviceable |
| `order.create` | `{ items, customer:{name, mobile, email?}, address, couponCode?, notes?, expectedTotal }` | `{ orderId, accessKey, total, expiresAt, razorpay:{keyId, orderId, amount, currency, ...} }` |
| `payment.verify` | `{ orderId, accessKey, razorpay_order_id, razorpay_payment_id, razorpay_signature }` | `{ state: paid, pending or failed, order }` |
| `payment.failed` | `{ orderId, accessKey, reason }` | records that the customer abandoned or failed payment |
| `order.get` | `{ orderId, accessKey }` | full order view (confirmation page) |
| `order.track` | `{ orderId, mobile }` | limited view: masked mobile, no street address. Rate-limited. |
| `enquiry.create` | `{ items, request? }` | `{ enquiryId, url }`, a wa.me link with the message |
| `contact.submit` | `{ name, mobile?, email?, subject?, message, website (honeypot), startedAt }` | ok |
| `newsletter.subscribe` | `{ email }` | ok (only when enabled) |

## Build actions (need `BUILD_TOKEN`)

`build.images` and `build.imageExport` list and export the store's photos for the website build.

## Admin actions (need `token`, with role permission checked on the server)

| Permission | Actions |
|---|---|
| any user | `auth.login`, `auth.me`, `auth.logout`, `auth.changePassword` |
| orders | `dashboard.get`, `orders.list/get/updateStatus/note/csv`, `enquiries.list/confirm/close` |
| catalog | `products.list/get/save/setStatus/bulkUpdate/uploadImage/removeImage`, `categories.list/save`, `site.publish` |
| inventory | `inventory.list/adjust/log` |
| payments | `payments.list/refund/markPaid/reconcile` |
| customers | `customers.list/get`, `messages.list` |
| coupons | `coupons.list/save` |
| shipping | `shipping.save`, `shipping.shiprocket` |
| reports | `reports.run` (daily, weekly, monthly, product, category, status, payment_method, inventory, low_stock, stock_movement) |
| settings | `settings.get/save` |
| content | `content.list/save` |
| users | `users.list/save/resetPassword`, `audit.list` |

## Error codes

| Code | Meaning |
|---|---|
| `BAD_REQUEST` | Invalid input; the message names the field |
| `NOT_FOUND` | Record not found |
| `AUTH`, `AUTH_FAILED` | Not signed in, or the session ended |
| `LOCKED` | Too many failed sign-ins |
| `MUST_CHANGE` | Temporary password must be changed first |
| `FORBIDDEN` | Role not allowed |
| `DUPLICATE` | Duplicate write |
| `RATE_LIMIT` | Too many requests |
| `BUSY` | Lock contention; retry |
| `ONLINE_DISABLED` | Online payment not available |
| `CART_CHANGED`, `PRICE_CHANGED` | Cart no longer valid; `quote` holds the new figures |
| `INVALID_SIGNATURE`, `PAYMENT_MISMATCH`, `PAYMENT_START_FAILED` | Payment problems |
| `INCOMPLETE` | Product missing required fields for activation |
| `SPAM` | Contact form blocked |
| `SERVER` | Unexpected error; includes a reference ID, never a stack trace |
