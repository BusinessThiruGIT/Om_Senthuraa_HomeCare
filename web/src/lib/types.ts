export type StockState = 'in' | 'low' | 'out';

export interface Product {
  id: string; sku: string; name: string; slug: string;
  categoryId: string; categoryName: string; categorySlug: string;
  shortDescription: string; description: string; usage: string; ingredients: string; safety: string;
  packageSize: string; unit: string; mrp: number; price: number; discountPct: number; gstRate: number;
  images: string[]; stock: StockState; available: number;
  featured: boolean; newArrival: boolean; shipsNationwide: boolean;
  sold: number; sortOrder: number; createdAt: string; updatedAt: string;
  /** Draft shown as "Price coming soon": not orderable, no price. */
  comingSoon?: boolean;
}

export interface Category { id: string; name: string; slug: string; description: string; image: string; order: number; count: number }

export interface ContentBlock { title: string; body: string; approved: boolean; updatedAt: string }

export interface Catalog {
  generatedAt: string;
  settings: Record<string, string>;
  categories: Category[];
  products: Product[];
  bestSellers: string[];
  content: Record<string, ContentBlock>;
  states: string[];
  features: { onlineCheckout: boolean; whatsapp: boolean; newsletter: boolean; razorpayKeyId: string };
}

export interface CartItem { productId: string; quantity: number }

export interface QuoteLine {
  productId: string; quantity: number; ok: boolean; issue: string; name: string; sku?: string; slug?: string;
  packageSize?: string; unit?: string; image?: string; mrp?: number; unitPrice: number; gstRate?: number; available?: number;
  lineSubtotal: number; discount: number; tax: number; lineTotal: number;
}

export interface Quote {
  lines: QuoteLine[]; subtotal: number; discount: number;
  coupon: { code: string; applied: boolean; message: string };
  shipping: { configured: boolean; charge: number; free: boolean; serviceable: boolean; message: string; freeShippingGap?: number; pinChecked?: boolean };
  tax: number; pricesIncludeTax: boolean; total: number; issues: string[]; ok: boolean;
  online: { enabled: boolean; reasons: string[] };
}

export interface Address { fullName: string; mobile: string; line1: string; line2: string; landmark: string; city: string; district: string; state: string; pin: string }

export interface OrderView {
  orderId: string; date: string; source: string; status: string; paymentStatus: string; paymentMethod: string;
  items: { name: string; sku: string; packageSize: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number; discount: number; shipping: number; tax: number; pricesIncludeTax: boolean; total: number; couponCode: string;
  shipment: { courier: string; trackingNumber: string; trackingUrl: string; status: string; dispatchDate: string; deliveryDate: string } | null;
  timeline: { label: string; done: boolean }[];
  address: Partial<Address>; customer: { name: string; mobile: string; email?: string }; notes?: string; reservationExpires?: string;
}
