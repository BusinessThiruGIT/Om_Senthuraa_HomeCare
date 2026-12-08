/**
 * ProductService.gs: products, product images (Google Drive) and the Drive seed.
 *
 * Image references stored in Main_Image_URL / Gallery_Image_URLs:
 *   drive:<fileId>   a Drive file (originals are never modified); the site build turns it into WebP sizes
 *   https://...      an external image
 *   /path            a file already in the website's public folder
 */

/* ------------------------------ helpers ---------------------------- */

function vImageRef_(ref) {
  var s = vStr_(ref, 'Image', { max: 1000 });
  if (/^drive:[A-Za-z0-9_\-]{10,}$/.test(s)) return s;
  return vUrl_(s, 'Image');
}

function productImages_(p) {
  var list = [];
  if (p.Main_Image_URL) list.push(p.Main_Image_URL);
  listSetting_(p.Gallery_Image_URLs).forEach(function (r) { if (list.indexOf(r) < 0) list.push(r); });
  return list;
}

function setProductImages_(p, refs) {
  p.Main_Image_URL = refs[0] || '';
  p.Gallery_Image_URLs = refs.slice(1).join(',');
}

function discountPct_(mrp, price) {
  return mrp > 0 && price > 0 && price < mrp ? Math.round((mrp - price) / mrp * 100) : 0;
}

/** Returns the reason a product can't be shown/sold, or '' if it is complete. */
function productMissing_(p) {
  var miss = [];
  if (!p.Product_Name) miss.push('name');
  if (!p.Category_ID) miss.push('category');
  if (!(p.Selling_Price > 0)) miss.push('selling price');
  if (!(p.MRP > 0)) miss.push('MRP');
  if (p.MRP > 0 && p.Selling_Price > p.MRP) miss.push('selling price must not exceed MRP');
  if (!p.Package_Size) miss.push('package size');
  if (!productImages_(p).length) miss.push('image');
  return miss.join(', ');
}

/* --------------------------- stock & sales ------------------------- */

/** Reserved (unpaid online orders, not yet expired) quantity per product. */
function reservedMap_() {
  var now = nowStamp_(), map = {};
  readAll_('Stock_Reservations').forEach(function (r) {
    if (r.Status === 'Active' && r.Expires_At > now) map[r.Product_ID] = (map[r.Product_ID] || 0) + r.Quantity;
  });
  return map;
}

function availableQty_(p, reserved) {
  return Math.max(0, (Number(p.Stock_Quantity) || 0) - ((reserved || reservedMap_())[p.Product_ID] || 0));
}

function stockState_(p, avail) {
  if (avail <= 0) return 'out';
  var t = Number(p.Low_Stock_Threshold) || 0;
  return avail <= t ? 'low' : 'in';
}

/** Units sold per product, from orders that were actually paid/confirmed (best sellers use REAL sales only). */
function unitsSoldMap_() {
  var ok = {};
  readAll_('Orders').forEach(function (o) { if (o.Stock_Deducted && o.Order_Status !== 'Cancelled' && o.Order_Status !== 'Refunded') ok[o.Order_ID] = true; });
  var map = {};
  readAll_('Order_Items').forEach(function (it) { if (ok[it.Order_ID]) map[it.Product_ID] = (map[it.Product_ID] || 0) + it.Quantity; });
  return map;
}

/* ------------------------------ public ----------------------------- */

function publicProduct_(p, cat, reserved, sold) {
  var avail = availableQty_(p, reserved);
  return {
    id: p.Product_ID, sku: p.SKU, name: p.Product_Name, slug: p.Slug,
    categoryId: p.Category_ID, categoryName: cat ? cat.Category_Name : '', categorySlug: cat ? cat.Slug : '',
    shortDescription: p.Short_Description, description: p.Full_Description,
    usage: p.Usage_Instructions, ingredients: p.Ingredients, safety: p.Safety_Info,
    packageSize: p.Package_Size, unit: p.Unit, mrp: p.MRP, price: p.Selling_Price, discountPct: discountPct_(p.MRP, p.Selling_Price),
    gstRate: p.GST_Rate, images: productImages_(p), stock: stockState_(p, avail), available: Math.min(avail, 99),
    featured: p.Featured, newArrival: p.New_Arrival, shipsNationwide: p.Ships_Nationwide,
    sold: sold[p.Product_ID] || 0, sortOrder: p.Sort_Order, createdAt: p.Created_At, updatedAt: p.Updated_At, comingSoon: false
  };
}

/** Draft product shown as "Price coming soon": real name and photo only, never orderable (cart/order still require Active). */
function isComingSoon_(p, cats) {
  return settingBool_('SHOW_COMING_SOON') && p.Product_Status === 'Draft' && !!cats[p.Category_ID] && !!p.Product_Name && productImages_(p).length > 0;
}

function comingSoonProduct_(p, cat) {
  var out = publicProduct_(p, cat, {}, {});
  out.mrp = 0; out.price = 0; out.discountPct = 0; out.stock = 'out'; out.available = 0; out.sold = 0;
  out.featured = false; out.comingSoon = true;
  return out;
}

/** Live price/stock for products on screen (the static pages may be a few minutes old). */
function productLive_(d) {
  var ids = Array.isArray(d.ids) ? d.ids.slice(0, 100).map(function (x) { return vId_(x, 'product'); }) : [];
  var reserved = reservedMap_(), out = {};
  ids.forEach(function (id) {
    var p = findBy_('Products', 'Product_ID', id);
    if (!p || p.Product_Status !== 'Active') { out[id] = { active: false }; return; }
    var avail = availableQty_(p, reserved);
    out[id] = { active: true, price: p.Selling_Price, mrp: p.MRP, discountPct: discountPct_(p.MRP, p.Selling_Price), stock: stockState_(p, avail), available: Math.min(avail, 99) };
  });
  return out;
}

/* ------------------------------- admin ----------------------------- */

function adminProduct_(p, cats, reserved, sold) {
  var cat = cats[p.Category_ID];
  return {
    id: p.Product_ID, sku: p.SKU, name: p.Product_Name, slug: p.Slug, categoryId: p.Category_ID, categoryName: cat ? cat.Category_Name : '',
    shortDescription: p.Short_Description, description: p.Full_Description, usage: p.Usage_Instructions, ingredients: p.Ingredients, safety: p.Safety_Info,
    packageSize: p.Package_Size, unit: p.Unit, mrp: p.MRP, price: p.Selling_Price, discountPct: p.Discount_Percentage, gstRate: p.GST_Rate, hsn: p.HSN_Code,
    images: productImages_(p), stock: p.Stock_Quantity, reserved: reserved[p.Product_ID] || 0, available: availableQty_(p, reserved),
    lowStock: p.Low_Stock_Threshold, featured: p.Featured, newArrival: p.New_Arrival, shipsNationwide: p.Ships_Nationwide,
    status: p.Product_Status, sortOrder: p.Sort_Order, sold: sold[p.Product_ID] || 0, missing: productMissing_(p) ? productMissing_(p).split(', ') : [], // admin UI expects a list
    source: p.Source_Ref, createdAt: p.Created_At, updatedAt: p.Updated_At
  };
}

function categoryMap_() {
  var m = {};
  readAll_('Categories').forEach(function (c) { m[c.Category_ID] = c; });
  return m;
}

function productsAdminList_(d) {
  var cats = categoryMap_(), reserved = reservedMap_(), sold = unitsSoldMap_();
  var q = String(d.q || '').toLowerCase().trim();
  var rows = readAll_('Products').filter(function (p) {
    if (d.status && p.Product_Status !== d.status) return false;
    if (!d.status && p.Product_Status === 'Archived' && !d.includeArchived) return false;
    if (d.categoryId && p.Category_ID !== d.categoryId) return false;
    if (q && (p.Product_Name + ' ' + p.SKU + ' ' + p.Product_ID).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).map(function (p) { return adminProduct_(p, cats, reserved, sold); });
  rows.sort(function (a, b) { return (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name); });
  return paginate_(rows, d);
}

function productAdminGet_(d) {
  var p = findBy_('Products', 'Product_ID', vId_(d.id, 'product'));
  if (!p) throw appError_('Product not found.', 'NOT_FOUND');
  return adminProduct_(p, categoryMap_(), reservedMap_(), unitsSoldMap_());
}

function paginate_(rows, d) {
  var size = Math.min(Math.max(Number(d.pageSize) || 50, 1), 500);
  var page = Math.max(Number(d.page) || 1, 1);
  return { total: rows.length, page: page, pageSize: size, rows: rows.slice((page - 1) * size, page * size) };
}

/** Create or edit. Stock is NOT edited here (only opening stock on create); use inventory.adjust. */
function productSave_(ctx, d) {
  var f = {
    name: vStr_(d.name, 'Product name', { required: true, max: 120 }),
    sku: vStr_(d.sku, 'SKU', { max: 40 }).toUpperCase(),
    categoryId: d.categoryId ? vId_(d.categoryId, 'category') : '',
    shortDescription: vStr_(d.shortDescription, 'Short description', { max: 300 }),
    description: vStr_(d.description, 'Full description', { max: 5000, multiline: true }),
    usage: vStr_(d.usage, 'Usage instructions', { max: 3000, multiline: true }),
    ingredients: vStr_(d.ingredients, 'Ingredients', { max: 3000, multiline: true }),
    safety: vStr_(d.safety, 'Safety information', { max: 3000, multiline: true }),
    packageSize: vStr_(d.packageSize, 'Package size', { max: 40 }),
    unit: vStr_(d.unit, 'Unit', { max: 20 }),
    mrp: vNum_(d.mrp, 'MRP', { min: 0, max: 1000000 }),
    price: vNum_(d.price, 'Selling price', { min: 0, max: 1000000 }),
    gstRate: vNum_(d.gstRate, 'GST rate', { min: 0, max: 40 }),
    hsn: vStr_(d.hsn, 'HSN code', { max: 10 }),
    lowStock: vNum_(d.lowStock, 'Low-stock threshold', { integer: true, min: 0, max: 100000, dflt: Number(setting_('LOW_STOCK_DEFAULT')) || 0 }),
    featured: vBool_(d.featured), newArrival: vBool_(d.newArrival),
    shipsNationwide: d.shipsNationwide === undefined ? true : vBool_(d.shipsNationwide),
    sortOrder: vNum_(d.sortOrder, 'Sort order', { integer: true, min: 0, max: 99999, dflt: 0 }),
    slug: slugify_(vStr_(d.slug, 'URL slug', { max: 80 }) || vStr_(d.name, 'Product name', { required: true, max: 120 })),
    images: Array.isArray(d.images) ? d.images.slice(0, 12).map(vImageRef_) : null,
    openingStock: vNum_(d.openingStock, 'Opening stock', { integer: true, min: 0, max: 1000000, dflt: 0 })
  };
  if (f.sku && !/^[A-Z0-9][A-Z0-9\-_\/.]{0,39}$/.test(f.sku)) throw appError_('SKU can use letters, numbers and - _ / . only.');
  if (f.mrp > 0 && f.price > f.mrp) throw appError_('Selling price cannot be more than MRP.');

  var saved = withLock_(function () {
    var all = readAll_('Products');
    all.forEach(function (p) {
      if (p.Product_ID === d.id) return;
      if (f.sku && p.SKU === f.sku) throw appError_('SKU ' + f.sku + ' is already used by ' + p.Product_Name + '.');
      if (p.Slug === f.slug) throw appError_('Another product already uses the URL slug "' + f.slug + '".');
    });
    if (f.categoryId && !findBy_('Categories', 'Category_ID', f.categoryId)) throw appError_('Category not found.');
    var p, isNew = !d.id;
    if (isNew) {
      p = { Product_ID: newId_('product'), Product_Status: 'Draft', Stock_Quantity: 0, Alert_State: 'NORMAL', Created_At: nowStamp_() };
    } else {
      p = findBy_('Products', 'Product_ID', vId_(d.id, 'product'));
      if (!p) throw appError_('Product not found.', 'NOT_FOUND');
    }
    p.Product_Name = f.name; p.SKU = f.sku; p.Slug = f.slug; p.Category_ID = f.categoryId;
    p.Short_Description = f.shortDescription; p.Full_Description = f.description; p.Usage_Instructions = f.usage;
    p.Ingredients = f.ingredients; p.Safety_Info = f.safety; p.Package_Size = f.packageSize; p.Unit = f.unit;
    p.MRP = f.mrp; p.Selling_Price = f.price; p.Discount_Percentage = discountPct_(f.mrp, f.price);
    p.GST_Rate = f.gstRate; p.HSN_Code = f.hsn; p.Low_Stock_Threshold = f.lowStock;
    p.Featured = f.featured; p.New_Arrival = f.newArrival; p.Ships_Nationwide = f.shipsNationwide; p.Sort_Order = f.sortOrder;
    if (f.images) {
      var known = productImages_(p);
      f.images.forEach(function (r) {
        if (/^drive:/.test(r) && known.indexOf(r) < 0) throw appError_('Upload new photos with "Add image"; Drive references cannot be typed in.');
      });
      setProductImages_(p, f.images);
    }
    if (p.Product_Status === 'Active' && productMissing_(p)) throw appError_('An active product needs: ' + productMissing_(p) + '. Set it to Draft first or complete these fields.');
    p.Updated_At = nowStamp_();
    if (isNew) {
      appendRow_('Products', p);
      if (f.openingStock > 0) applyStockChange_(p.Product_ID, f.openingStock, 'OPENING', '', 'Opening stock', ctx.user);
    } else {
      updateRow_('Products', p);
    }
    return p;
  });
  audit_(ctx.user, d.id ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED', 'Product', saved.Product_ID,
    saved.Product_Name + ' MRP ' + saved.MRP + ' SP ' + saved.Selling_Price + ' ' + saved.Product_Status);
  catalogChanged_();
  return { id: saved.Product_ID, slug: saved.Slug };
}

function productSetStatus_(ctx, d) {
  var status = vOneOf_(d.status, PRODUCT_STATUSES, 'status');
  var p = withLock_(function () {
    var rec = findBy_('Products', 'Product_ID', vId_(d.id, 'product'));
    if (!rec) throw appError_('Product not found.', 'NOT_FOUND');
    if (status === 'Active') {
      var miss = productMissing_(rec);
      if (miss) throw appError_('Before activating, please add: ' + miss + '.', 'INCOMPLETE');
      var cat = findBy_('Categories', 'Category_ID', rec.Category_ID);
      if (!cat || cat.Status !== 'Active') throw appError_('The product category is not active.');
    }
    rec.Product_Status = status; rec.Updated_At = nowStamp_();
    return updateRow_('Products', rec);
  });
  audit_(ctx.user, 'PRODUCT_STATUS', 'Product', p.Product_ID, status);
  catalogChanged_();
  return { id: p.Product_ID, status: status };
}

/** Bulk price / flag / status updates: [{id, price?, mrp?, featured?, newArrival?, status?, lowStock?}] */
function productsBulkUpdate_(ctx, d) {
  var items = Array.isArray(d.items) ? d.items.slice(0, 500) : [];
  if (!items.length) throw appError_('Nothing to update.');
  var results = withLock_(function () {
    var out = [];
    items.forEach(function (it) {
      var p = findBy_('Products', 'Product_ID', vId_(it.id, 'product'));
      if (!p) { out.push({ id: it.id, ok: false, error: 'not found' }); return; }
      var copy = JSON.parse(JSON.stringify(p));
      try {
        if (it.mrp !== undefined) copy.MRP = vNum_(it.mrp, 'MRP', { min: 0 });
        if (it.price !== undefined) copy.Selling_Price = vNum_(it.price, 'Selling price', { min: 0 });
        if (copy.MRP > 0 && copy.Selling_Price > copy.MRP) throw appError_('price above MRP');
        if (it.featured !== undefined) copy.Featured = vBool_(it.featured);
        if (it.newArrival !== undefined) copy.New_Arrival = vBool_(it.newArrival);
        if (it.lowStock !== undefined) copy.Low_Stock_Threshold = vNum_(it.lowStock, 'Low-stock threshold', { integer: true, min: 0 });
        if (it.status !== undefined) copy.Product_Status = vOneOf_(it.status, PRODUCT_STATUSES, 'status');
        if (copy.Product_Status === 'Active' && productMissing_(copy)) throw appError_('incomplete: ' + productMissing_(copy));
        copy.Discount_Percentage = discountPct_(copy.MRP, copy.Selling_Price);
        copy.Updated_At = nowStamp_();
        copy._row = p._row;
        updateRow_('Products', copy);
        out.push({ id: p.Product_ID, ok: true });
      } catch (e) { out.push({ id: p.Product_ID, ok: false, error: e.message }); }
    });
    return out;
  });
  audit_(ctx.user, 'PRODUCTS_BULK', 'Product', '', results.filter(function (r) { return r.ok; }).length + ' updated');
  catalogChanged_();
  return results;
}

/* ------------------------------- images ---------------------------- */

var IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** dataUrl: "data:image/jpeg;base64,...". Stored in the store's own Drive folder (originals elsewhere are untouched). */
function productUploadImage_(ctx, d) {
  var m = String(d.dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw appError_('Please upload a JPG, PNG or WebP image.');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) throw appError_('Image is too large (max 8 MB).');
  var pid = vId_(d.productId, 'product');
  var p0 = findBy_('Products', 'Product_ID', pid);
  if (!p0) throw appError_('Product not found.', 'NOT_FOUND');
  var folder = DriveApp.getFolderById(ensureUploadFolder_());
  var file = folder.createFile(Utilities.newBlob(bytes, m[1], p0.Slug + '-' + fmt_(new Date(), 'yyyyMMddHHmmss') + '.' + IMAGE_TYPES[m[1]]));
  var ref = 'drive:' + file.getId();
  withLock_(function () {
    var p = findBy_('Products', 'Product_ID', pid);
    var refs = productImages_(p);
    if (d.makeMain) refs.unshift(ref); else refs.push(ref);
    setProductImages_(p, refs.slice(0, 12));
    p.Updated_At = nowStamp_();
    updateRow_('Products', p);
  });
  audit_(ctx.user, 'PRODUCT_IMAGE_ADDED', 'Product', pid, ref);
  catalogChanged_();
  return { ref: ref };
}

/** Removes the reference only. The Drive file is kept (originals are preserved). */
function productRemoveImage_(ctx, d) {
  var pid = vId_(d.productId, 'product'), ref = vImageRef_(d.ref);
  withLock_(function () {
    var p = findBy_('Products', 'Product_ID', pid);
    if (!p) throw appError_('Product not found.', 'NOT_FOUND');
    var refs = productImages_(p).filter(function (r) { return r !== ref; });
    if (p.Product_Status === 'Active' && !refs.length) throw appError_('An active product needs at least one image.');
    setProductImages_(p, refs);
    p.Updated_At = nowStamp_();
    updateRow_('Products', p);
  });
  audit_(ctx.user, 'PRODUCT_IMAGE_REMOVED', 'Product', pid, ref);
  catalogChanged_();
  return { ok: true };
}

/** All Drive images the website needs (active products, active categories). Used by the site build. */
function buildImageList_() {
  var refs = {};
  var cats = {};
  readAll_('Categories').forEach(function (c) { if (c.Status === 'Active') { cats[c.Category_ID] = true; if (c.Category_Image) refs[c.Category_Image] = true; } });
  readAll_('Products').forEach(function (p) {
    if ((p.Product_Status === 'Active' && cats[p.Category_ID]) || isComingSoon_(p, cats)) productImages_(p).forEach(function (r) { refs[r] = true; });
  });
  var logo = setting_('LOGO_URL');
  if (logo) refs[logo] = true;
  return Object.keys(refs).filter(function (r) { return /^drive:/.test(r); }).map(function (r) { return { ref: r, fileId: r.slice(6) }; });
}

/** Returns one Drive image, resized by Google to at most 1600px, as base64. Only files the store references. */
function imageExport_(d) {
  var fileId = vStr_(d.fileId, 'fileId', { required: true, max: 100 });
  var allowed = buildImageList_().some(function (x) { return x.fileId === fileId; });
  if (!allowed) throw appError_('Not allowed.', 'FORBIDDEN');
  var size = Math.min(Math.max(Number(d.size) || 1600, 200), 2400);
  var token = ScriptApp.getOAuthToken();
  var meta = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) +
    '?fields=id,name,mimeType,size,thumbnailLink,imageMediaMetadata(width,height)&supportsAllDrives=true',
    { headers: { Authorization: 'Bearer ' + token } }).getContentText());
  var blob = null;
  if (meta.thumbnailLink) {
    var url = meta.thumbnailLink.replace(/=s\d+$/, '') + '=s' + size;
    var res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
    if (res.getResponseCode() === 200) blob = res.getBlob();
  }
  if (!blob) {
    if (Number(meta.size) > 20 * 1024 * 1024) throw appError_('Image too large to export and no thumbnail available.');
    blob = DriveApp.getFileById(fileId).getBlob();
  }
  return { fileId: fileId, name: meta.name, mimeType: blob.getContentType(), width: meta.imageMediaMetadata ? meta.imageMediaMetadata.width : null,
    height: meta.imageMediaMetadata ? meta.imageMediaMetadata.height : null, base64: Utilities.base64Encode(blob.getBytes()) };
}

/* ------------------------------ Drive seed ------------------------- */

/** Files that show several products together: used as the category image, never as a product. */
var GROUP_SHOT_PATTERNS = [/all\s*flavou?rs/i, /^herbal\s+soaps\./i, /^all\s+soaps\./i, /\(\s*all\s*\)/i];
var DRIVE_ROOT_FOLDER_ID = '1Esm36wn_jid3Dvuzk8hVVA6QRDER8iIQ'; // "OM Senthuraa" photo folder in the store account's Drive

function cleanProductName_(fileName) {
  var s = String(fileName).replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/^\s*\d+\s*[-_.]\s*/, '');
  s = s.replace(/\(\s*/g, '(').replace(/\s*\)/g, ')').replace(/\)(?=[A-Za-z])/g, ') ').replace(/\s+/g, ' ').trim();
  s = titleCase_(s).replace(/\b(With|And|Of|For|In)\b/g, function (w) { return w.toLowerCase(); });
  return s;
}

/**
 * Creates one category per sub-folder and one DRAFT product per photo (or per product sub-folder).
 * Price, size and SKU stay blank: the owner completes them in the admin before activating.
 * Idempotent: items already created from the same Drive file/folder are skipped.
 */
function seedFromDrive(rootFolderId) {
  assertOwner_();
  var root = DriveApp.getFolderById(rootFolderId || DRIVE_ROOT_FOLDER_ID);
  var report = { categories: 0, products: 0, groupShots: 0, skipped: 0 };
  withLock_(function () {
    var catBySrc = {}, prodBySrc = {};
    readAll_('Categories').forEach(function (c) { if (c.Source_Ref) catBySrc[c.Source_Ref] = c; });
    readAll_('Products').forEach(function (p) { if (p.Source_Ref) prodBySrc[p.Source_Ref] = p; });
    var folders = [], it = root.getFolders();
    while (it.hasNext()) folders.push(it.next());
    folders.sort(function (a, b) { return a.getName().localeCompare(b.getName()); });
    folders.forEach(function (folder, idx) {
      var src = 'drive-folder:' + folder.getId();
      var cat = catBySrc[src];
      if (!cat) {
        var name = titleCase_(folder.getName().trim());
        cat = appendRow_('Categories', { Category_ID: newId_('category'), Category_Name: name, Slug: slugify_(name), Description: '',
          Category_Image: '', Display_Order: (idx + 1) * 10, Status: 'Active', Source_Ref: src, Created_At: nowStamp_(), Updated_At: nowStamp_() });
        report.categories++;
      }
      var entries = [];
      var files = folder.getFiles();
      while (files.hasNext()) { var f = files.next(); if (/^image\//.test(f.getMimeType())) entries.push({ name: f.getName(), refs: ['drive:' + f.getId()], src: 'drive-file:' + f.getId() }); }
      var subs = folder.getFolders(); // "each product has its own folder" layout
      while (subs.hasNext()) {
        var sub = subs.next(), refs = [], sf = sub.getFiles();
        while (sf.hasNext()) { var x = sf.next(); if (/^image\//.test(x.getMimeType())) refs.push({ id: x.getId(), name: x.getName() }); }
        refs.sort(function (a, b) { return a.name.localeCompare(b.name); });
        if (refs.length) entries.push({ name: sub.getName(), refs: refs.map(function (r) { return 'drive:' + r.id; }), src: 'drive-folder:' + sub.getId() });
      }
      entries.sort(function (a, b) { return a.name.localeCompare(b.name); });
      entries.forEach(function (en, i) {
        if (GROUP_SHOT_PATTERNS.some(function (re) { return re.test(en.name); })) {
          if (!cat.Category_Image) { cat.Category_Image = en.refs[0]; cat.Updated_At = nowStamp_(); updateRow_('Categories', cat); }
          report.groupShots++;
          return;
        }
        if (prodBySrc[en.src]) { report.skipped++; return; }
        var pname = cleanProductName_(en.name);
        var slug = slugify_(pname), n = 2;
        while (readAll_('Products').some(function (p) { return p.Slug === slug; })) slug = slugify_(pname) + '-' + (n++);
        var rec = { Product_ID: newId_('product'), SKU: '', Product_Name: pname, Slug: slug, Category_ID: cat.Category_ID,
          MRP: 0, Selling_Price: 0, Discount_Percentage: 0, GST_Rate: 0, Stock_Quantity: 0,
          Low_Stock_Threshold: Number(setting_('LOW_STOCK_DEFAULT')) || 0, Featured: false, New_Arrival: false, Ships_Nationwide: true,
          Product_Status: 'Draft', Sort_Order: (i + 1) * 10, Alert_State: 'NORMAL', Source_Ref: en.src, Created_At: nowStamp_(), Updated_At: nowStamp_() };
        setProductImages_(rec, en.refs);
        appendRow_('Products', rec);
        report.products++;
      });
    });
  });
  invalidateCatalog_();
  Logger.log('Seed result: ' + JSON.stringify(report));
  Logger.log('Products are DRAFTS. Add MRP, selling price, package size (and SKU/GST) in the admin, then set them Active.');
  return report;
}
