# Admin guide

Sign in at `/admin/`. Sessions last 6 hours. After 5 wrong passwords, the account is locked for 15 minutes.

| Role | Can use |
|---|---|
| Owner | Everything |
| Staff | Products, categories, orders, WhatsApp enquiries, inventory, shipping, customers and messages |

Every change is written to the **Audit log** (Users & audit log).

## Products

- Products start as **Draft**. A product can only be made **Active** when it has:
  - a name and a category
  - a selling price and an MRP, with the price not above the MRP
  - a package size
  - at least one photo
- The editor lists anything missing.
- **Coming soon:** while the setting `SHOW_COMING_SOON` is TRUE (the default), Draft products that have a photo appear on the website as *Price coming soon*. They show the name and photo only and can't be added to the cart or ordered. Once you activate a product, it shows its price and can be ordered. Set the setting to FALSE to hide drafts completely.
- Status meanings:
  - **Inactive:** hidden from the store, kept for later.
  - **Archived:** removed from lists.
- Use **bulk select** to activate or deactivate several products at once.
- **Stock is not edited on the product.** Set *opening stock* when you create a product. After that, use Inventory, which keeps a log.
- **Photos:** use *Add photo* (JPEG, PNG or WebP, up to 8 MB). The first photo is the main one.
  - New photos reach the website at the next publish (Dashboard → *Publish website changes*, or automatically within 15 minutes).
- Only enter ingredients, usage and safety text that is printed on the product label.
- Confirm GST rates and HSN codes with your accountant.

## Inventory

- **Available = in stock − held for checkout.**
- A checkout holds stock for `RESERVATION_MINUTES` (default 20). If the customer doesn't pay, the hold is released automatically.
- Adjustments:
  - Add stock
  - Remove stock
  - Damaged / expired
  - Customer return
- Every adjustment needs a reason and appears in the Movement log.
- Low-stock alert emails go to `ALERT_EMAIL` once per product, when stock first drops to the threshold, and again when it runs out.

## Orders

Status flow: Order Placed → Payment Confirmed → Processing → Packed → Shipped → Out for Delivery → Delivered.

- **Cancel:** deducted stock goes back to stock automatically, once only.
- **On Hold:** the payment arrived after the stock hold expired and the item is gone, or the amount was wrong. Check the admin notes, then either fulfil the order or refund it.
- **Refunds:** open the order → *Refund*.
  - Razorpay payments can be refunded through Razorpay directly.
  - Other payments are recorded with your UPI or bank reference.
  - Tick *Return items to stock* only if the goods came back.
- *Export CSV* downloads the filtered orders.

## WhatsApp enquiries

- An enquiry is **not** an order. Agree the items, delivery charge and payment with the customer on WhatsApp first.
- Then open the enquiry → **Confirm order**. Only then is stock deducted.
- If no order follows, use *Close without order*.
- Phone orders: *New WhatsApp / phone order*.

## Payments

- The list of payment records.
- *Check pending payments now* asks Razorpay about unfinished payments and releases expired holds. This also runs every 10 minutes.

## Shipping

On the order:

- **Add shipment (manual):** courier, tracking number, tracking URL and dates. Shipped and delivered statuses move the order forward.
- **Create in Shiprocket:** only if Shiprocket is configured. Enter the parcel weight and size.

## Reports

Daily, weekly or monthly sales; sales by product or category; orders by status; payment methods; inventory; low stock; stock movement. Each report can be downloaded as CSV.

## Website content and settings

- **Website content:**
  - homepage text, About sections, the 5 policies and the FAQ;
  - homepage and About blocks appear only when **Approved**;
  - policies show a "draft awaiting review" notice until approved, so have them checked by a legal adviser first;
  - **Load suggested drafts into empty blocks** fills only blocks that are still empty with starter text (policies, FAQ, About, homepage). It never overwrites your text and never approves anything. Replace every `[to fill in: ...]`, then approve. Testimonials and offers are never drafted: add only real ones.
- **Settings:** business details, WhatsApp number, shipping charge, tax mode, PIN code rules and the announcement bar.
  - API keys are **not** here. They live in Script Properties.
- Settings take effect on the next page load. Pages built in advance (the page title, SEO text) update after the next publish.

## Users

- Owners can add users. A temporary password is shown **once**; the user must change it at first sign-in.
- Owners can also reset passwords and deactivate users.
- The last active Owner cannot be removed.
- If every Owner is locked out, run `resetAdminPassword('email')` in the Apps Script editor.
