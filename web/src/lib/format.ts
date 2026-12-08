export const inr = (n: number) =>
  '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });

export const inr2 = (n: number) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function dateLabel(stamp: string) {
  if (!stamp) return '';
  const [d, t] = stamp.split(' ');
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(y, m - 1, day);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + (t ? ', ' + t.slice(0, 5) : '');
}

export const isMobile = (s: string) => /^[6-9]\d{9}$/.test(s.replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''));
export const isPin = (s: string) => /^[1-9]\d{5}$/.test(s.trim());
export const isEmail = (s: string) => !s || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

/** Splits admin-entered plain text into paragraphs (no HTML is ever injected). */
export const paragraphs = (s: string) => String(s || '').split(/\n\s*\n|\r\n\s*\r\n/).map((p) => p.trim()).filter(Boolean);
export const lines = (s: string) => String(s || '').split(/\r?\n/).map((p) => p.trim()).filter(Boolean);
