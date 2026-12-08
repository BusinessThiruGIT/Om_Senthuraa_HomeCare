/**
 * OrderItemService.gs: order lines are SNAPSHOTS (name, SKU, size, prices, tax at the time of order),
 * so editing a product later never changes a past order.
 */

function writeOrderItems_(orderId, quoteLines) {
  requireLock_();
  return appendRows_('Order_Items', quoteLines.map(function (l, i) {
    return { Order_Item_ID: orderId + '-' + pad_(i + 1, 2), Order_ID: orderId, Product_ID: l.productId, SKU: l.sku || '', Product_Name: l.name,
      Package_Size: [l.packageSize, l.unit && l.packageSize && l.packageSize.indexOf(l.unit) < 0 ? l.unit : ''].filter(String).join(' '),
      Quantity: l.quantity, Unit_Price: l.unitPrice, Discount: l.discount || 0, Line_Total: l.lineTotal, MRP: l.mrp || 0, GST_Rate: l.gstRate || 0, Tax: l.tax || 0 };
  }));
}

function orderItems_(orderId) {
  return filterBy_('Order_Items', 'Order_ID', orderId).map(function (it) {
    return { productId: it.Product_ID, sku: it.SKU, name: it.Product_Name, packageSize: it.Package_Size, quantity: it.Quantity,
      unitPrice: it.Unit_Price, discount: it.Discount, lineTotal: it.Line_Total, mrp: it.MRP, gstRate: it.GST_Rate, tax: it.Tax };
  });
}
