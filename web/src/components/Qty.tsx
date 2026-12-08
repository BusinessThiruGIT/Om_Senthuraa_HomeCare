'use client';
export default function Qty({ value, onChange, max = 999, label = 'Quantity' }: { value: number; onChange: (n: number) => void; max?: number; label?: string }) {
  const set = (n: number) => onChange(Math.max(1, Math.min(max || 999, n)));
  return (
    <div className="inline-flex items-center rounded-full border border-sage-300 bg-white" role="group" aria-label={label}>
      <button type="button" className="h-10 w-10 rounded-full text-lg text-forest-800 hover:bg-sage-100 disabled:opacity-40" onClick={() => set(value - 1)} disabled={value <= 1} aria-label="Decrease quantity">−</button>
      <input type="number" inputMode="numeric" min={1} max={max} value={value} aria-label={label}
        onChange={(e) => set(parseInt(e.target.value || '1', 10))} className="w-12 border-0 bg-transparent text-center font-semibold [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none" />
      <button type="button" className="h-10 w-10 rounded-full text-lg text-forest-800 hover:bg-sage-100 disabled:opacity-40" onClick={() => set(value + 1)} disabled={value >= max} aria-label="Increase quantity">+</button>
    </div>
  );
}
