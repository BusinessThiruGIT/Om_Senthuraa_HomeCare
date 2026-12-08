'use client';
import { usePathname } from 'next/navigation';
import { useCatalog } from './Providers';
import { IconWhatsApp } from './Icons';

/** General "chat with us" button (not an order). Only shown when the official number is configured. */
export default function FloatingWhatsApp() {
  const { catalog } = useCatalog();
  const path = usePathname();
  const n = catalog.settings.WHATSAPP_NUMBER;
  if (!catalog.features.whatsapp || !n || path.startsWith('/admin') || path.startsWith('/checkout')) return null;
  const text = encodeURIComponent(`Hello ${catalog.settings.BUSINESS_NAME}, I have a question.`);
  return (
    <a href={`https://wa.me/${n}?text=${text}`} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp"
      className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#1f9d55] text-white shadow-lift transition hover:scale-105">
      <IconWhatsApp className="h-7 w-7" />
    </a>
  );
}
