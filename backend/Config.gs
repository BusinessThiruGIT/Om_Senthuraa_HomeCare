/**
 * Om Senthuraa Homecare Products - e-commerce backend
 * Config.gs: sheet schemas, default settings, constants.
 *
 * Column types: s = text (stored as plain text, never a formula), n = number, b = boolean.
 * Business details are NEVER hardcoded here: they start blank in the Settings sheet.
 */

var APP = {
  NAME: 'Om Senthuraa Homecare Products',
  SPREADSHEET_TITLE: 'OM SENTHURAA – E-COMMERCE MANAGEMENT SYSTEM',
  UPLOAD_FOLDER: 'OMS Product Uploads',
  CURRENCY: 'INR',
  SCHEMA_VERSION: 1
};

/** Script Properties keys. Secrets live ONLY here, never in sheets or frontend code. */
var PROP = {
  SHEET_ID: 'SHEET_ID',
  UPLOAD_FOLDER_ID: 'UPLOAD_FOLDER_ID',
  ENV: 'ENV',                                  // dev | test | prod
  RAZORPAY_KEY_ID: 'RAZORPAY_KEY_ID',
  RAZORPAY_KEY_SECRET: 'RAZORPAY_KEY_SECRET',
  RAZORPAY_WEBHOOK_TOKEN: 'RAZORPAY_WEBHOOK_TOKEN', // random token in the webhook URL (?key=...)
  SHIPROCKET_EMAIL: 'SHIPROCKET_EMAIL',
  SHIPROCKET_PASSWORD: 'SHIPROCKET_PASSWORD',
  DEPLOY_HOOK_URL: 'DEPLOY_HOOK_URL',          // Cloudflare Pages deploy hook
  BUILD_TOKEN: 'BUILD_TOKEN',                  // lets the site build read draft-free catalogue + images
  SITE_DIRTY: 'SITE_DIRTY'
};

var ORDER_STATUSES = ['Order Placed', 'Payment Confirmed', 'Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Refunded', 'On Hold'];
var PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Expired', 'Refunded', 'Partially Refunded'];
var PRODUCT_STATUSES = ['Draft', 'Active', 'Inactive', 'Archived'];
var OFFLINE_PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Cash on Delivery', 'Cash', 'Other'];
var SHIPPING_STATUSES = ['Pending', 'Packed', 'Shipped', 'In Transit', 'Out for Delivery', 'Delivered', 'Returned', 'Cancelled'];

/** Allowed status moves. Cancelled/Refunded/Delivered are terminal except Delivered -> Refunded. */
var ORDER_TRANSITIONS = {
  'Order Placed': ['Payment Confirmed', 'Processing', 'Cancelled', 'On Hold'],
  'Payment Confirmed': ['Processing', 'Packed', 'Cancelled', 'On Hold'],
  'On Hold': ['Payment Confirmed', 'Processing', 'Cancelled'],
  'Processing': ['Packed', 'Shipped', 'Cancelled', 'On Hold'],
  'Packed': ['Shipped', 'Cancelled', 'On Hold'],
  'Shipped': ['Out for Delivery', 'Delivered'],
  'Out for Delivery': ['Delivered'],
  'Delivered': ['Refunded'],
  'Cancelled': ['Refunded'],
  'Refunded': []
};

var SCHEMA = {
  Products: { key: 'Product_ID', cols: [
    ['Product_ID', 's'], ['SKU', 's'], ['Product_Name', 's'], ['Slug', 's'], ['Category_ID', 's'],
    ['Short_Description', 's'], ['Full_Description', 's'], ['Usage_Instructions', 's'], ['Ingredients', 's'], ['Safety_Info', 's'],
    ['Package_Size', 's'], ['Unit', 's'], ['MRP', 'n'], ['Selling_Price', 'n'], ['Discount_Percentage', 'n'],
    ['GST_Rate', 'n'], ['HSN_Code', 's'], ['Main_Image_URL', 's'], ['Gallery_Image_URLs', 's'],
    ['Stock_Quantity', 'n'], ['Low_Stock_Threshold', 'n'], ['Featured', 'b'], ['New_Arrival', 'b'], ['Ships_Nationwide', 'b'],
    ['Product_Status', 's'], ['Sort_Order', 'n'], ['Alert_State', 's'], ['Source_Ref', 's'], ['Created_At', 's'], ['Updated_At', 's']
  ] },
  Categories: { key: 'Category_ID', cols: [
    ['Category_ID', 's'], ['Category_Name', 's'], ['Slug', 's'], ['Description', 's'], ['Category_Image', 's'],
    ['Display_Order', 'n'], ['Status', 's'], ['Source_Ref', 's'], ['Created_At', 's'], ['Updated_At', 's']
  ] },
  Customers: { key: 'Customer_ID', cols: [
    ['Customer_ID', 's'], ['Full_Name', 's'], ['Mobile', 's'], ['Email', 's'], ['Created_At', 's'], ['Updated_At', 's'],
    ['Total_Orders', 'n'], ['Total_Spent', 'n']
  ] },
  Addresses: { key: 'Address_ID', cols: [
    ['Address_ID', 's'], ['Customer_ID', 's'], ['Full_Name', 's'], ['Mobile', 's'], ['Address_Line_1', 's'], ['Address_Line_2', 's'],
    ['Landmark', 's'], ['City', 's'], ['District', 's'], ['State', 's'], ['PIN_Code', 's'], ['Is_Default', 'b'], ['Created_At', 's']
  ] },
  Orders: { key: 'Order_ID', cols: [
    ['Order_ID', 's'], ['Customer_ID', 's'], ['Order_Date', 's'], ['Order_Source', 's'], ['Subtotal', 'n'], ['Discount', 'n'],
    ['Shipping_Charge', 'n'], ['Tax', 'n'], ['Total_Amount', 'n'], ['Payment_Method', 's'], ['Payment_Status', 's'], ['Order_Status', 's'],
    ['Delivery_Address_ID', 's'], ['Customer_Notes', 's'], ['Created_At', 's'], ['Updated_At', 's'],
    ['Customer_Name', 's'], ['Customer_Mobile', 's'], ['Customer_Email', 's'], ['Coupon_Code', 's'], ['Access_Key', 's'],
    ['Stock_Deducted', 'b'], ['Reservation_Expires', 's'], ['Enquiry_ID', 's'], ['Prices_Include_Tax', 'b'], ['Address_Snapshot', 's'], ['Admin_Notes', 's']
  ] },
  Order_Items: { key: 'Order_Item_ID', cols: [
    ['Order_Item_ID', 's'], ['Order_ID', 's'], ['Product_ID', 's'], ['SKU', 's'], ['Product_Name', 's'], ['Package_Size', 's'],
    ['Quantity', 'n'], ['Unit_Price', 'n'], ['Discount', 'n'], ['Line_Total', 'n'], ['MRP', 'n'], ['GST_Rate', 'n'], ['Tax', 'n']
  ] },
  Payments: { key: 'Payment_ID', cols: [
    ['Payment_ID', 's'], ['Order_ID', 's'], ['Gateway', 's'], ['Gateway_Order_ID', 's'], ['Gateway_Payment_ID', 's'], ['Amount', 'n'],
    ['Currency', 's'], ['Payment_Status', 's'], ['Signature_Verified', 'b'], ['Transaction_Reference', 's'], ['Payment_Date', 's'], ['Created_At', 's'],
    ['Method', 's'], ['Refund_Amount', 'n'], ['Refund_Reference', 's'], ['Notes', 's'], ['Updated_At', 's']
  ] },
  Inventory_Log: { key: 'Log_ID', cols: [
    ['Log_ID', 's'], ['Product_ID', 's'], ['Transaction_Type', 's'], ['Quantity', 'n'], ['Previous_Stock', 'n'], ['New_Stock', 'n'],
    ['Order_ID', 's'], ['Reason', 's'], ['Created_At', 's'], ['Updated_By', 's']
  ] },
  Coupons: { key: 'Coupon_ID', cols: [
    ['Coupon_ID', 's'], ['Coupon_Code', 's'], ['Discount_Type', 's'], ['Discount_Value', 'n'], ['Minimum_Order_Value', 'n'], ['Maximum_Discount', 'n'],
    ['Start_Date', 's'], ['End_Date', 's'], ['Usage_Limit', 'n'], ['Used_Count', 'n'], ['Status', 's'], ['Description', 's'], ['Created_At', 's']
  ] },
  Shipping: { key: 'Shipping_ID', cols: [
    ['Shipping_ID', 's'], ['Order_ID', 's'], ['Courier_Name', 's'], ['Shipment_ID', 's'], ['Tracking_Number', 's'], ['Shipping_Charge', 'n'],
    ['Shipping_Status', 's'], ['Tracking_URL', 's'], ['Dispatch_Date', 's'], ['Delivery_Date', 's'], ['Notes', 's'], ['Updated_At', 's']
  ] },
  Settings: { key: 'Setting_Key', cols: [
    ['Setting_Key', 's'], ['Setting_Value', 's'], ['Description', 's'], ['Updated_At', 's']
  ] },
  Admin_Users: { key: 'User_ID', cols: [
    ['User_ID', 's'], ['Name', 's'], ['Email', 's'], ['Role', 's'], ['Status', 's'], ['Password_Hash', 's'], ['Salt', 's'],
    ['Must_Change_Password', 'b'], ['Last_Login', 's'], ['Created_At', 's']
  ] },
  Audit_Log: { key: 'Log_ID', cols: [
    ['Log_ID', 's'], ['Timestamp', 's'], ['User', 's'], ['Action', 's'], ['Entity', 's'], ['Entity_ID', 's'], ['Details', 's']
  ] },
  Stock_Reservations: { key: 'Reservation_ID', cols: [
    ['Reservation_ID', 's'], ['Order_ID', 's'], ['Product_ID', 's'], ['Quantity', 'n'], ['Expires_At', 's'], ['Status', 's'], ['Created_At', 's']
  ] },
  Enquiries: { key: 'Enquiry_ID', cols: [
    ['Enquiry_ID', 's'], ['Created_At', 's'], ['Items_JSON', 's'], ['Subtotal', 'n'], ['Customer_Name', 's'], ['Customer_Mobile', 's'],
    ['Customer_Request', 's'], ['Status', 's'], ['Order_ID', 's'], ['Updated_At', 's']
  ] },
  Contact_Messages: { key: 'Message_ID', cols: [
    ['Message_ID', 's'], ['Name', 's'], ['Mobile', 's'], ['Email', 's'], ['Subject', 's'], ['Message', 's'], ['Status', 's'], ['Created_At', 's']
  ] },
  Content: { key: 'Content_Key', cols: [
    ['Content_Key', 's'], ['Title', 's'], ['Body', 's'], ['Approved', 'b'], ['Updated_At', 's'], ['Updated_By', 's']
  ] },
  Newsletter: { key: 'Email', cols: [
    ['Email', 's'], ['Status', 's'], ['Created_At', 's']
  ] }
};

/** [key, default, description, public?]  Business details start BLANK on purpose. */
var DEFAULT_SETTINGS = [
  ['BUSINESS_NAME', 'Om Senthuraa Homecare Products', 'Business name shown everywhere', true],
  ['TAGLINE', '', 'Short line under the logo / hero', true],
  ['LOGO_URL', '', 'Logo image (site path like /brand/logo.png or a full https URL)', true],
  ['PHONE', '', 'Business phone number', true],
  ['WHATSAPP_NUMBER', '', 'Official WhatsApp Business number, digits with country code, e.g. 91XXXXXXXXXX', true],
  ['EMAIL', '', 'Public business email', true],
  ['ADDRESS', '', 'Business address (multi-line allowed)', true],
  ['BUSINESS_HOURS', '', 'e.g. Mon-Sat 9:00-18:00', true],
  ['MAP_EMBED_URL', '', 'Google Maps embed URL (https://www.google.com/maps/embed?...)', true],
  ['FACEBOOK_URL', '', 'Facebook page URL', true],
  ['INSTAGRAM_URL', '', 'Instagram profile URL', true],
  ['YOUTUBE_URL', '', 'YouTube channel URL', true],
  ['GSTIN', '', 'GST registration number (blank if not registered)', true],
  ['PRICES_INCLUDE_GST', 'TRUE', 'TRUE: selling prices already include GST. FALSE: GST is added at checkout', true],
  ['SHIPPING_FLAT_RATE', '', 'Flat shipping charge in ₹. Online checkout stays OFF until this is set (0 allowed)', true],
  ['FREE_SHIPPING_ABOVE', '', 'Free shipping when the order value (after discount) reaches this amount. Blank = never', true],
  ['PIN_ALLOW_PREFIXES', '', 'Comma-separated PIN prefixes we deliver to (e.g. 600,641). Blank = all India', false],
  ['PIN_DENY_LIST', '', 'Comma-separated PIN codes we do NOT deliver to', false],
  ['LOCAL_PIN_PREFIXES', '', 'PIN prefixes allowed for products marked "local delivery only"', false],
  ['SHIPPING_NOTE', '', 'Shown at checkout, e.g. dispatch time', true],
  ['MIN_ORDER_VALUE', '', 'Minimum order value for online checkout. Blank = none', true],
  ['ONLINE_PAYMENTS_ENABLED', 'FALSE', 'TRUE after Razorpay keys are set and tested', true],
  ['WHATSAPP_ENABLED', 'TRUE', 'Show WhatsApp ordering buttons (needs WHATSAPP_NUMBER)', true],
  ['RESERVATION_MINUTES', '20', 'How long stock is held for an unpaid online order', false],
  ['LOW_STOCK_DEFAULT', '5', 'Default low-stock threshold for new products', false],
  ['ANNOUNCEMENT_TEXT', '', 'Announcement bar text (offers etc.)', true],
  ['ANNOUNCEMENT_ACTIVE', 'FALSE', 'Show the announcement bar', true],
  ['NEWSLETTER_ENABLED', 'FALSE', 'Show newsletter sign-up', true],
  ['SHOW_COMING_SOON', 'TRUE', 'Show Draft products that have a photo as "Price coming soon" (not orderable) until you activate them', false],
  ['SITE_URL', '', 'Public website URL, e.g. https://www.example.in (used in emails & links)', true],
  ['ALERT_EMAIL', '', 'Where low-stock and new-order alerts go', false],
  ['EMAIL_NOTIFICATIONS', 'TRUE', 'Send customer order emails', false],
  ['SENDER_NAME', 'Om Senthuraa Homecare Products', 'Name customer emails are sent as', false]
];

/** Content blocks (editable in admin). Bodies start empty; nothing is invented. */
var DEFAULT_CONTENT = [
  ['home_hero_title', 'Homepage headline'],
  ['home_hero_subtitle', 'Homepage sub-headline'],
  ['home_why_choose_us', 'Why Choose Us (one point per line: Title | text)'],
  ['home_testimonials', 'Genuine testimonials (one per line: Name | quote). Leave empty to hide'],
  ['home_offers', 'Special offers (one per line). Leave empty to hide'],
  ['about_intro', 'About: company introduction'],
  ['about_story', 'About: business story'],
  ['about_mission', 'About: mission'],
  ['about_vision', 'About: vision'],
  ['about_philosophy', 'About: product philosophy'],
  ['policy_privacy', 'Privacy Policy'],
  ['policy_terms', 'Terms and Conditions'],
  ['policy_shipping', 'Shipping Policy'],
  ['policy_cancellation', 'Cancellation Policy'],
  ['policy_returns', 'Return and Refund Policy'],
  ['faq', 'FAQ (blocks: "Q: question" line then "A: answer" line)']
];

/** Admin roles -> permissions. */
var ROLE_PERMS = {
  Owner: ['catalog', 'orders', 'inventory', 'payments', 'customers', 'coupons', 'shipping', 'reports', 'settings', 'users', 'content'],
  Staff: ['catalog', 'orders', 'inventory', 'shipping', 'customers']
};

var HASH_ITERATIONS = 1000;
var SESSION_SECONDS = 6 * 3600;
var MAX_FAILED_LOGINS = 5;
var LOCKOUT_SECONDS = 900;
