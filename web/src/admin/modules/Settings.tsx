'use client';
import { useState } from 'react';
import { Badge, ErrorBox, Field, H1, Loading, useAction, useAdmin, useLoad } from '../shared';

type Setting = { key: string; value: string; description: string; isPublic: boolean; updatedAt: string };
type Integrations = { env: string; razorpayKeys: boolean; razorpayMode: string; shiprocket: boolean; deployHook: boolean; onlineCheckout: { enabled: boolean; reasons: string[] } };
const GROUPS: [string, string[]][] = [
  ['Business details', ['BUSINESS_NAME', 'TAGLINE', 'LOGO_URL', 'PHONE', 'WHATSAPP_NUMBER', 'EMAIL', 'ADDRESS', 'BUSINESS_HOURS', 'MAP_EMBED_URL', 'GSTIN', 'SITE_URL']],
  ['Social links', ['FACEBOOK_URL', 'INSTAGRAM_URL', 'YOUTUBE_URL']],
  ['Checkout, tax & shipping', ['ONLINE_PAYMENTS_ENABLED', 'WHATSAPP_ENABLED', 'PRICES_INCLUDE_GST', 'SHIPPING_FLAT_RATE', 'FREE_SHIPPING_ABOVE', 'MIN_ORDER_VALUE', 'SHIPPING_NOTE', 'PIN_ALLOW_PREFIXES', 'PIN_DENY_LIST', 'LOCAL_PIN_PREFIXES', 'RESERVATION_MINUTES']],
  ['Store & notifications', ['ANNOUNCEMENT_ACTIVE', 'ANNOUNCEMENT_TEXT', 'NEWSLETTER_ENABLED', 'SHOW_COMING_SOON', 'LOW_STOCK_DEFAULT', 'EMAIL_NOTIFICATIONS', 'ALERT_EMAIL', 'SENDER_NAME']]
];
const BOOL = /_(ENABLED|ACTIVE|INCLUDE_GST|NOTIFICATIONS|COMING_SOON)$/;

export default function Settings() {
  const { call } = useAdmin();
  const s = useLoad(() => call<{ settings: Setting[]; integrations: Integrations }>('settings.get'), []);
  const [vals, setVals] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  if (s.error) return <ErrorBox text={s.error} />;
  if (!s.data) return <Loading />;
  const by = Object.fromEntries(s.data.settings.map((x) => [x.key, x]));
  const val = (k: string) => (k in vals ? vals[k] : String(by[k]?.value ?? ''));
  const grouped = new Set(GROUPS.flatMap(([, ks]) => ks));
  const other = s.data.settings.map((x) => x.key).filter((k) => !grouped.has(k));
  const changed = Object.keys(vals).filter((k) => vals[k] !== String(by[k]?.value ?? ''));
  const i = s.data.integrations;
  const save = async () => {
    const r = await run(() => call<{ settings: Setting[]; integrations: Integrations }>('settings.save', { values: Object.fromEntries(changed.map((k) => [k, vals[k]])) }, true), 'Settings saved. Publish the website to update pages built in advance.');
    if (r) { s.setData(r); setVals({}); }
  };
  const field = (k: string) => by[k] && (BOOL.test(k)
    ? <Field key={k} label={k} value={val(k).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE'} onChange={(v) => setVals({ ...vals, [k]: v })} options={['TRUE', 'FALSE']} hint={by[k].description} />
    : <Field key={k} label={k} value={val(k)} onChange={(v) => setVals({ ...vals, [k]: v })} hint={by[k].description} textarea={k === 'ADDRESS' || k === 'BUSINESS_HOURS'} />);

  return (
    <div>
      <H1 actions={<button className="btn-primary px-5 py-2 text-sm" disabled={busy || !changed.length} onClick={save}>Save {changed.length ? `${changed.length} change${changed.length > 1 ? 's' : ''}` : ''}</button>}>Settings</H1>
      <div className="card mb-6 p-5 text-sm">
        <p className="font-semibold text-forest-900">Integrations (environment: {i.env})</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge tone={i.razorpayKeys ? 'green' : 'amber'}>Razorpay: {i.razorpayKeys ? `${i.razorpayMode} keys set` : 'no keys'}</Badge>
          <Badge tone={i.onlineCheckout.enabled ? 'green' : 'amber'}>Online checkout: {i.onlineCheckout.enabled ? 'on' : 'off'}</Badge>
          <Badge tone={i.shiprocket ? 'green' : 'grey'}>Shiprocket: {i.shiprocket ? 'connected' : 'not set'}</Badge>
          <Badge tone={i.deployHook ? 'green' : 'amber'}>Website deploy hook: {i.deployHook ? 'set' : 'not set'}</Badge>
        </div>
        {!i.onlineCheckout.enabled && i.onlineCheckout.reasons.length > 0 && <ul className="mt-2 list-disc pl-5 text-charcoal-700">{i.onlineCheckout.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        <p className="mt-2 text-xs text-charcoal-500">API keys and passwords are kept in Apps Script → Project Settings → Script Properties, never on this page.</p>
      </div>
      {[...GROUPS, ['Other', other] as [string, string[]]].filter(([, ks]) => ks.some((k) => by[k])).map(([title, ks]) => (
        <section key={title} className="card mb-6 p-5">
          <h2 className="mb-4 font-semibold text-forest-900">{title}</h2>
          <div className="grid gap-4 md:grid-cols-2">{ks.map(field)}</div>
        </section>
      ))}
    </div>
  );
}
