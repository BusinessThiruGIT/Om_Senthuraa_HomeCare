import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="container-x py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="h-display mt-2 text-4xl">Page not found</h1>
      <p className="mt-3 text-charcoal-700">The page you are looking for does not exist or has moved.</p>
      <div className="mt-8 flex justify-center gap-3"><Link href="/" className="btn-primary">Go home</Link><Link href="/shop/" className="btn-outline">Shop</Link></div>
    </div>
  );
}
