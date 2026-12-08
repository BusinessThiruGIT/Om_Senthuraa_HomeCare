'use client';
import { usePathname } from 'next/navigation';

/** Hides the storefront header/footer/floating buttons on admin pages. */
export default function StoreChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname() || '';
  return path.startsWith('/admin') ? null : <>{children}</>;
}
