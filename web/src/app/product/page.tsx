'use client';
// Fallback for products activated after the last site build (their /p/<slug>/ page doesn't exist yet).
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ProductDetail from '@/components/ProductDetail';

function Inner() {
  const s = useSearchParams().get('s') || '';
  return <ProductDetail slug={s} />;
}

export default function ProductFallbackPage() {
  return <Suspense><Inner /></Suspense>;
}
