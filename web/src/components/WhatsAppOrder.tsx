'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import type { CartItem } from '@/lib/types';
import { useCatalog, useToast } from './Providers';
import { IconWhatsApp } from './Icons';

/**
 * "Order through WhatsApp": the server records an enquiry (reference ENQ...) and builds the
 * pre-filled message with the official number. This is an ENQUIRY, not a confirmed order.
 * Hidden entirely until the owner configures the WhatsApp number.
 */
export default function WhatsAppOrder({ items, label = 'Order on WhatsApp', className = 'btn-whatsapp', request = '', compact = false, iconOnly = false }:
  { items: CartItem[]; label?: string; className?: string; request?: string; compact?: boolean; iconOnly?: boolean }) {
  const { catalog } = useCatalog();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!catalog.features.whatsapp || !items.length) return null;
  const go = async () => {
    // Open the tab synchronously (popup blockers), then point it at WhatsApp once the server answers.
    const win = window.open('about:blank', '_blank');
    setBusy(true);
    try {
      const r = await api<{ url: string; enquiryId: string }>('enquiry.create', { items, request }, { mutating: true });
      if (win) win.location.href = r.url; else window.location.href = r.url;
      toast('WhatsApp opened. Send the message to place your enquiry (ref ' + r.enquiryId + ').');
    } catch (e) {
      if (win) win.close();
      toast((e as Error).message, 'error');
    } finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={go} disabled={busy} className={className} aria-label={label + ' (opens WhatsApp)'}>
      <IconWhatsApp className={compact ? 'h-4 w-4' : 'h-5 w-5'} />
      {iconOnly ? <span className="sr-only">{label}</span> : busy ? 'Opening…' : label}
    </button>
  );
}
