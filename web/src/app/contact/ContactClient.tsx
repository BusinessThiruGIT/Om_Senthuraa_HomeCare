'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { isEmail, isMobile, lines } from '@/lib/format';
import { useCatalog } from '@/components/Providers';
import { IconClock, IconMail, IconPhone, IconPin, IconWhatsApp } from '@/components/Icons';

export default function ContactClient() {
  const { catalog } = useCatalog();
  const s = catalog.settings;
  const started = useRef(0);
  useEffect(() => { started.current = Date.now(); }, []);
  const [f, setF] = useState({ name: '', mobile: '', email: '', subject: '', message: '', website: '' });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!f.name.trim()) return setMsg({ ok: false, text: 'Please enter your name.' });
    if (!f.mobile && !f.email) return setMsg({ ok: false, text: 'Please give a mobile number or an email so we can reply.' });
    if (f.mobile && !isMobile(f.mobile)) return setMsg({ ok: false, text: 'Enter a valid 10-digit mobile number.' });
    if (!isEmail(f.email)) return setMsg({ ok: false, text: 'Enter a valid email address.' });
    if (!f.message.trim()) return setMsg({ ok: false, text: 'Please write your message.' });
    setBusy(true);
    try {
      await api('contact.submit', { ...f, startedAt: started.current }, { mutating: true });
      setMsg({ ok: true, text: 'Thank you. Your message has been sent and we will get back to you soon.' });
      setF({ name: '', mobile: '', email: '', subject: '', message: '', website: '' });
    } catch (ex) { setMsg({ ok: false, text: (ex as Error).message }); }
    finally { setBusy(false); }
  }

  const wa = catalog.features.whatsapp && s.WHATSAPP_NUMBER ? `https://wa.me/${s.WHATSAPP_NUMBER}` : '';
  const has = s.PHONE || s.EMAIL || s.ADDRESS || s.BUSINESS_HOURS || wa;
  return (
    <div className="container-x py-10 sm:py-16">
      <p className="eyebrow">Contact</p>
      <h1 className="h-display mt-2 text-4xl sm:text-5xl">We are happy to help</h1>
      <div className="mt-10 grid gap-8 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          {has ? (
            <ul className="card space-y-4 p-6 text-[15px]">
              {s.PHONE && <li className="flex gap-3"><IconPhone className="h-5 w-5 shrink-0 text-forest-700" /><a href={`tel:${s.PHONE.replace(/\s/g, '')}`} className="hover:underline">{s.PHONE}</a></li>}
              {wa && <li className="flex gap-3"><IconWhatsApp className="h-5 w-5 shrink-0 text-[#1f9d55]" /><a href={wa} target="_blank" rel="noopener noreferrer" className="hover:underline">Chat on WhatsApp</a></li>}
              {s.EMAIL && <li className="flex gap-3"><IconMail className="h-5 w-5 shrink-0 text-forest-700" /><a href={`mailto:${s.EMAIL}`} className="break-all hover:underline">{s.EMAIL}</a></li>}
              {s.ADDRESS && <li className="flex gap-3"><IconPin className="h-5 w-5 shrink-0 text-forest-700" /><address className="not-italic">{lines(s.ADDRESS).map((l) => <span key={l} className="block">{l}</span>)}</address></li>}
              {s.BUSINESS_HOURS && <li className="flex gap-3"><IconClock className="h-5 w-5 shrink-0 text-forest-700" /><span className="whitespace-pre-line">{s.BUSINESS_HOURS}</span></li>}
            </ul>
          ) : <p className="card p-6 text-charcoal-700">Send us a message with the form and we will reply.</p>}
          {s.MAP_EMBED_URL && <iframe title="Our location on Google Maps" src={s.MAP_EMBED_URL} className="aspect-[4/3] w-full rounded-2xl border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />}
        </div>
        <form onSubmit={submit} className="card grid gap-4 p-6 sm:grid-cols-2" noValidate>
          <div className="sm:col-span-2"><label htmlFor="c-name" className="label">Name *</label><input id="c-name" className="input" value={f.name} onChange={set('name')} autoComplete="name" maxLength={80} /></div>
          <div><label htmlFor="c-mob" className="label">Mobile</label><input id="c-mob" className="input" inputMode="tel" value={f.mobile} onChange={set('mobile')} autoComplete="tel-national" /></div>
          <div><label htmlFor="c-em" className="label">Email</label><input id="c-em" type="email" className="input" value={f.email} onChange={set('email')} autoComplete="email" /></div>
          <div className="sm:col-span-2"><label htmlFor="c-sub" className="label">Subject</label><input id="c-sub" className="input" value={f.subject} onChange={set('subject')} maxLength={120} /></div>
          <div className="sm:col-span-2"><label htmlFor="c-msg" className="label">Message *</label><textarea id="c-msg" className="input min-h-36" value={f.message} onChange={set('message')} maxLength={3000} /></div>
          {/* Honeypot: hidden from people, bots fill it in. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label></div>
          {msg && <p role="status" className={`sm:col-span-2 rounded-xl px-4 py-3 ${msg.ok ? 'bg-sage-100 text-forest-800' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
          <div className="sm:col-span-2"><button className="btn-primary px-8 py-3" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button></div>
        </form>
      </div>
    </div>
  );
}
