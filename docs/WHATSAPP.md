# WhatsApp ordering

## Setup

In admin **Settings**:

- Set `WHATSAPP_NUMBER` to the official WhatsApp Business number. A 10-digit number gets the `91` prefix automatically.
- Set `WHATSAPP_ENABLED` to TRUE.

All WhatsApp buttons stay hidden until the number is set.

## What the customer sees

**Order through WhatsApp** appears on product cards, product pages, the cart and checkout.

When the customer taps it:

1. The server records an **enquiry** with a reference such as `ENQ2600001`, using current server prices.
2. WhatsApp opens with a ready-made message, for example:

```
Hello Om Senthuraa Homecare Products,
I would like to order:

1. Beet Root with Rose - 100 g (SKU: SOAP-BR-100)
   Qty: 2 x ₹80.00 = ₹160.00

Items total (website prices): ₹160.00
Delivery charge and final total: please confirm.

Enquiry ref: ENQ2600001
```

The site tells the customer this is an enquiry, not a confirmed order. No stock is held or deducted at this point.

## What the business does

1. Reply on WhatsApp. Confirm availability, the delivery charge, the total and the payment method (UPI, bank transfer, cash on delivery).
2. In admin → **WhatsApp enquiries**, open the enquiry → **Confirm order**.
   - Enter the address and payment details.
   - Optionally override the delivery charge.
   - This creates a real order with source "WhatsApp" and deducts stock.
3. When the money arrives, go to Orders → open the order → **Mark paid (offline)** with the UPI or bank reference.
4. If the customer doesn't go ahead, use **Close without order**.

The floating WhatsApp button and the Contact page link open a general chat. They don't create an enquiry.
