/**
 * AddressService.gs: delivery addresses. An identical address for the same customer is reused.
 */

function saveAddress_(customerId, a) {
  requireLock_();
  var same = filterBy_('Addresses', 'Customer_ID', customerId).filter(function (x) {
    return x.Full_Name === a.fullName && x.Mobile === a.mobile && x.Address_Line_1 === a.line1 && x.Address_Line_2 === a.line2 &&
      x.Landmark === a.landmark && x.City === a.city && x.District === a.district && x.State === a.state && x.PIN_Code === a.pin;
  })[0];
  if (same) return same;
  var first = !filterBy_('Addresses', 'Customer_ID', customerId).length;
  return appendRow_('Addresses', { Address_ID: newId_('address'), Customer_ID: customerId, Full_Name: a.fullName, Mobile: a.mobile,
    Address_Line_1: a.line1, Address_Line_2: a.line2, Landmark: a.landmark, City: a.city, District: a.district, State: a.state,
    PIN_Code: a.pin, Is_Default: first, Created_At: nowStamp_() });
}

function addressView_(x) {
  return { id: x.Address_ID, fullName: x.Full_Name, mobile: x.Mobile, line1: x.Address_Line_1, line2: x.Address_Line_2, landmark: x.Landmark,
    city: x.City, district: x.District, state: x.State, pin: x.PIN_Code, isDefault: x.Is_Default };
}

function addressText_(a) {
  return [a.fullName, a.line1, a.line2, a.landmark ? 'Near ' + a.landmark : '', a.city + ', ' + a.district, a.state + ' - ' + a.pin, 'Mobile: ' + a.mobile].filter(String).join('\n');
}
