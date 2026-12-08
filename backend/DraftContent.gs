/**
 * Suggested DRAFT text for the website content blocks.
 * Loaded only when the owner clicks "Load suggested drafts" in admin > Content, and only into blocks that are still empty.
 * Drafts are never approved automatically. They contain no business facts: anything specific to the business is
 * written as [to fill in: ...] for the owner to replace. Testimonials and offers are deliberately not drafted.
 * Policies must be reviewed (ideally by a legal adviser) before they are approved.
 */
var DRAFT_CONTENT = {
  home_hero_title: 'Homecare products for everyday living',

  home_hero_subtitle: 'Incense, herbal soaps, herbal hair care and home cleaning products from Om Senthuraa. Browse the range and order online or through WhatsApp.',

  home_why_choose_us: [
    'Clear pricing | MRP, selling price and delivery charges are shown before you pay.',
    'Order your way | Pay online or send your order to us on WhatsApp.',
    'Track your order | Check your order status any time with your order ID and mobile number.',
    'Real help | Questions about a product or an order? Contact us and we will reply.'
  ].join('\n'),

  about_intro: 'Om Senthuraa Homecare Products makes and sells products for the home: agarbatti and dhoop, herbal soaps, herbal hair care, and home cleaning products such as dish wash gel and fabric whitener.\n\n[to fill in: where the business is based and since when]',

  about_story: '[to fill in: how and why the business started, who runs it, and how the products are made. Two or three short paragraphs in your own words.]',

  about_mission: '[to fill in: one or two sentences on what the business aims to do for its customers]',

  about_vision: '[to fill in: one or two sentences on where you want the business to be]',

  about_philosophy: '[to fill in: how you choose ingredients and make the products. Only include claims you can back up, for example about ingredients or testing.]',

  policy_privacy: [
    'This policy explains what personal information Om Senthuraa Homecare Products ("we") collects through this website and how it is used.',
    'What we collect\nWhen you place an order or send an enquiry we collect your name, mobile number, delivery address and, if you give it, your email address. When you use the contact form we collect the details you enter.',
    'How we use it\nWe use this information only to process and deliver your order, to contact you about your order or enquiry, and to keep the records the law requires. We do not sell your information.',
    'Payments\nOnline payments are handled by our payment partner, Razorpay. We do not see or store your card, UPI or bank details.',
    'Sharing\nWe share your name, address and mobile number with the courier company that delivers your order. We may share information where the law requires it.',
    'WhatsApp\nIf you order through WhatsApp, your messages are handled under WhatsApp\'s own terms and privacy policy.',
    'Keeping your information\nWe keep order records for as long as needed for accounts and tax purposes. [to fill in: period]',
    'Your choices\nYou can ask us to see, correct or delete your personal information by contacting us at [to fill in: email or phone].',
    'Changes\nWe may update this policy. The current version is always on this page.'
  ].join('\n\n'),

  policy_terms: [
    'These terms apply when you use this website or buy from Om Senthuraa Homecare Products ("we").',
    'Products and prices\nWe try to show product details, photos and prices accurately. Prices are in Indian Rupees. If a price shown is wrong, we will contact you before processing the order, and you may cancel it.',
    'Orders\nAn order is confirmed when online payment is completed, or when we confirm a WhatsApp order with you. We may decline or cancel an order, for example if a product is out of stock or a delivery address cannot be served; any payment received is then refunded in full.',
    'Use of products\nPlease read the label and usage instructions before use. Keep products out of reach of children. Incense and cone products must be used safely, away from anything that can catch fire. Do a patch test before using a new soap, oil or shampoo.',
    'Delivery, cancellation and returns\nThese are covered by our Shipping, Cancellation and Return and Refund policies.',
    'Liability\nTo the extent the law allows, our liability for any order is limited to the amount paid for that order.',
    'Governing law\nThese terms are governed by the laws of India. [to fill in: city] courts have jurisdiction.',
    'Contact\n[to fill in: business name, address, email and phone]'
  ].join('\n\n'),

  policy_shipping: [
    'Where we deliver\n[to fill in: areas or PIN codes you deliver to. Some products, such as liquids, may be delivered to selected local areas only; this is shown on the product page and checked at checkout.]',
    'Dispatch time\nOrders are usually dispatched within [to fill in: number] working days of confirmation.',
    'Delivery time\nDelivery usually takes [to fill in: number] working days after dispatch, depending on your location and the courier.',
    'Delivery charges\nThe delivery charge is shown in your cart and at checkout before you pay.',
    'Tracking\nOnce your order is dispatched you can track it on the Track Order page with your order ID and mobile number.',
    'Damaged or missing items\nIf a parcel arrives damaged or an item is missing, please contact us within [to fill in: number] days of delivery with photos of the parcel and the products.'
  ].join('\n\n'),

  policy_cancellation: [
    'Before dispatch\nYou can cancel an order before it is dispatched by contacting us with your order ID. If you paid online, the full amount is refunded to the original payment method.',
    'After dispatch\nOnce an order has been dispatched it cannot be cancelled. Please see our Return and Refund Policy.',
    'Cancellation by us\nWe may cancel an order if a product is unavailable or we cannot deliver to the address. Any payment received is refunded in full.',
    'Refund time\nRefunds are started within [to fill in: number] working days. The time for the money to reach your account depends on your bank or payment provider.'
  ].join('\n\n'),

  policy_returns: [
    'Because our products are consumable and personal-care items, we can accept returns only in these cases:',
    '• the product arrived damaged or leaking\n• you received the wrong product\n• an item was missing from your order',
    'How to request a return\nContact us within [to fill in: number] days of delivery with your order ID and photos of the product and packaging. Please keep the product and packaging until the request is resolved.',
    'What happens next\nAfter checking your request we will send a replacement or refund the amount paid for the affected item. If you paid online, the refund goes to the original payment method.',
    'Not accepted\nOpened or used products, except where they arrived damaged or were the wrong product.',
    'Contact\n[to fill in: email or phone for returns]'
  ].join('\n\n'),

  faq: [
    'Q: How do I place an order?',
    'A: Add products to your cart and check out online, or tap "Order on WhatsApp" to send your order to us. We confirm WhatsApp orders with you before they are placed.',
    'Q: How can I pay?',
    'A: Online through Razorpay (UPI, cards, net banking and wallets), when online payment is available. For WhatsApp orders we will tell you the payment options when we confirm the order.',
    'Q: How much is delivery?',
    'A: The delivery charge is shown in your cart and at checkout before you pay.',
    'Q: How long does delivery take?',
    'A: Orders are usually dispatched within [to fill in: number] working days. Delivery time depends on your location.',
    'Q: How do I track my order?',
    'A: Use the Track Order page with your order ID and the mobile number you used for the order.',
    'Q: Can I cancel my order?',
    'A: Yes, before it is dispatched. Contact us with your order ID. See our Cancellation Policy for details.',
    'Q: What if my product arrives damaged?',
    'A: Contact us within [to fill in: number] days of delivery with photos. See our Return and Refund Policy.',
    'Q: Do you deliver everywhere in India?',
    'A: [to fill in: where you deliver]. Some products are delivered to selected local areas only; this is shown on the product page.'
  ].join('\n')
};

/** Fills empty content blocks with the suggested drafts. Never overwrites text and never approves. */
function contentLoadDrafts_(ctx) {
  var filled = [];
  withLock_(function () {
    DEFAULT_CONTENT.forEach(function (c) {
      var key = c[0], text = DRAFT_CONTENT[key];
      if (!text) return;
      var r = findBy_('Content', 'Content_Key', key);
      if (r && String(r.Body || '').trim()) return;
      if (!r) r = appendRow_('Content', { Content_Key: key, Title: c[1] });
      r.Title = r.Title || c[1]; r.Body = text; r.Approved = false; r.Updated_At = nowStamp_(); r.Updated_By = 'suggested draft';
      updateRow_('Content', r);
      filled.push(key);
    });
  });
  audit_(ctx.user, 'CONTENT_DRAFTS_LOADED', 'Content', '', filled.length + ' blocks: ' + filled.join(', '));
  catalogChanged_();
  return { filled: filled };
}
