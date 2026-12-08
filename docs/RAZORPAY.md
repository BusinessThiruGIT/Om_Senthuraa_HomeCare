# Razorpay setup

Online checkout switches on only when **all three** of these are true. Until then, the site offers WhatsApp ordering instead.

1. Keys are present in Script Properties.
2. `ONLINE_PAYMENTS_ENABLED` is `TRUE` in admin Settings.
3. A shipping charge is set (`SHIPPING_FLAT_RATE`).

## Test mode first

1. In the Razorpay Dashboard, switch to **Test Mode** → Account & Settings → API Keys → Generate Key.
2. In Apps Script → Project Settings → Script Properties, set:
   - `RAZORPAY_KEY_ID` = `rzp_test_...`
   - `RAZORPAY_KEY_SECRET` = the secret
3. Webhook: Razorpay → Webhooks → Add.
   - URL: `<your /exec URL>?hook=razorpay&key=<RAZORPAY_WEBHOOK_TOKEN>`. The full URL is printed by `setup()`; the token is also shown masked by `showConfig()`.
   - Events: `payment.captured`, `payment.failed`, `order.paid`.
   - Razorpay's secret field: any value. It is not used; see below.
4. In admin Settings, set `ONLINE_PAYMENTS_ENABLED` to TRUE.
5. Place test orders using Razorpay's published test cards and UPI IDs (from Razorpay's documentation):
   - successful payment
   - failed payment
   - closing the payment window
   - two payments for the same order
6. Check each in admin → Orders and Payments, then record a test refund.

## How payments are protected

- **Server-side totals.** The browser never decides the price. The order total is recalculated on the server from the sheet.
  - If prices changed while the customer was on the checkout page, the order is refused with "prices changed" and the new total.
- **Payment confirmation.** An order is marked **Paid** only after:
  1. the HMAC-SHA256 signature check of `order_id|payment_id` with the key secret; **and**
  2. fetching the payment from Razorpay's API and confirming it is `captured`, for the right Razorpay order and the exact amount.
- **Webhooks.** Apps Script cannot read request headers, so Razorpay's `X-Razorpay-Signature` header cannot be checked. Instead:
  - the webhook URL carries a secret token;
  - every webhook is treated only as a hint: the server re-fetches the payment from Razorpay and trusts only that.
- **Idempotency.**
  - A paid order deducts stock **once**, however many times the verify callback, webhook and reconcile job see it.
  - A second payment for the same order is flagged in the payment notes for refund.
- **Late payments.** If a payment arrives after the hold expired:
  - the order is revived if stock still allows;
  - otherwise it goes **On Hold** for the admin to refund.

## Going live

1. Complete Razorpay KYC and activate the account.
2. Generate **live** keys and replace both Script Properties. The admin Settings page then shows "live keys set".
3. Add the same webhook in Live mode.
4. Make one small real payment and refund it.

Keep test and live keys in separate Apps Script projects (see DEPLOYMENT.md, Environments).
