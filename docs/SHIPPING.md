# Shipping guide

## Delivery charges (admin → Settings)

| Setting | Meaning |
|---|---|
| `SHIPPING_FLAT_RATE` | Delivery charge per order in ₹. **Blank means online checkout stays off**, so customers are never charged an unknown amount. |
| `FREE_SHIPPING_ABOVE` | Free delivery when the items total (after discount) reaches this amount. Blank means never free. |
| `MIN_ORDER_VALUE` | Smallest order accepted online. |
| `SHIPPING_NOTE` | Short text shown on product pages, for example the dispatch time. Write only what you actually do. |

## Where you deliver

| Setting | Meaning |
|---|---|
| `PIN_ALLOW_PREFIXES` | Comma-separated PIN code starts that you deliver to, for example `600,601,602`. Blank means all of India. |
| `PIN_DENY_LIST` | Exact PIN codes you cannot serve. |
| `LOCAL_PIN_PREFIXES` | PIN code starts for **local-only** products. Untick "Ships nationwide" on a product to make it local-only. |

**Check with your courier before shipping liquids** (oils, shampoo, dish wash gel, fabric whitener). Many couriers restrict or charge extra for liquids and chemicals. If yours does, mark those products local-only.

## Shipping an order manually (default)

On an order:

1. Click **Add shipment (manual)**.
2. Enter the courier, the tracking number, the tracking URL (`https://...`), the status and the dispatch date.
3. Save.

Customers see the courier, tracking number and a "Track with courier" link on the tracking page. Setting the shipment to Shipped, Out for Delivery or Delivered moves the order status forward.

## Shiprocket (optional)

1. Create a Shiprocket API user: Shiprocket → Settings → API → Create API user.
2. Put its email and password in Script Properties `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD`.
3. Add your pickup location in Shiprocket.
4. On an order, click **Create in Shiprocket**. Enter the packed weight and dimensions and the pickup location name.
5. The Shiprocket order, shipment ID and AWB are saved on the order.

Courier assignment and labels are handled in the Shiprocket dashboard. This integration has **not** been tested against a real Shiprocket account (no credentials were available).
