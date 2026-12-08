/**
 * CategoryService.gs: categories (from the Drive folders at seed time, then managed in admin).
 */

function categoriesAdminList_() {
  var counts = {};
  readAll_('Products').forEach(function (p) { if (p.Product_Status !== 'Archived') counts[p.Category_ID] = (counts[p.Category_ID] || 0) + 1; });
  return readAll_('Categories').slice().sort(byDisplayOrder_).map(function (c) {
    return { id: c.Category_ID, name: c.Category_Name, slug: c.Slug, description: c.Description, image: c.Category_Image,
      order: c.Display_Order, status: c.Status, products: counts[c.Category_ID] || 0 };
  });
}

function byDisplayOrder_(a, b) { return (a.Display_Order - b.Display_Order) || String(a.Category_Name).localeCompare(b.Category_Name); }

function categorySave_(ctx, d) {
  var name = vStr_(d.name, 'Category name', { required: true, max: 60 });
  var slug = slugify_(vStr_(d.slug, 'URL slug', { max: 80 }) || name);
  var desc = vStr_(d.description, 'Description', { max: 1000, multiline: true });
  var image = d.image ? vImageRef_(d.image) : '';
  var order = vNum_(d.order, 'Display order', { integer: true, min: 0, max: 9999, dflt: 0 });
  var status = vOneOf_(d.status || 'Active', ['Active', 'Inactive'], 'status');
  var saved = withLock_(function () {
    var all = readAll_('Categories');
    all.forEach(function (c) {
      if (c.Category_ID === d.id) return;
      if (c.Category_Name.toLowerCase() === name.toLowerCase()) throw appError_('A category with this name already exists.');
      if (c.Slug === slug) throw appError_('Another category already uses this URL slug.');
    });
    var rec;
    if (d.id) {
      rec = findBy_('Categories', 'Category_ID', vId_(d.id, 'category'));
      if (!rec) throw appError_('Category not found.', 'NOT_FOUND');
    } else {
      rec = { Category_ID: newId_('category'), Created_At: nowStamp_() };
    }
    rec.Category_Name = name; rec.Slug = slug; rec.Description = desc; rec.Category_Image = image;
    rec.Display_Order = order; rec.Status = status; rec.Updated_At = nowStamp_();
    return d.id ? updateRow_('Categories', rec) : appendRow_('Categories', rec);
  });
  audit_(ctx.user, d.id ? 'CATEGORY_UPDATED' : 'CATEGORY_CREATED', 'Category', saved.Category_ID, name + ' / ' + status);
  catalogChanged_();
  return { id: saved.Category_ID };
}
