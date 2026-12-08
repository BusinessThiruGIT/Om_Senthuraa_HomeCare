import { Suspense } from 'react';
import type { Metadata } from 'next';
import ShopClient from './ShopClient';

export const metadata: Metadata = { title: 'Shop all products', description: 'Browse all our homecare products with prices, sizes and availability.', alternates: { canonical: '/shop/' } };

export default function ShopPage() {
  return <Suspense><ShopClient /></Suspense>;
}
