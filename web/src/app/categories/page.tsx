'use client';
import Link from 'next/link';
import { useCatalog } from '@/components/Providers';
import ProductImage from '@/components/ProductImage';

export default function CategoriesPage() {
  const { catalog } = useCatalog();
  return (
    <div className="container-x py-8 sm:py-12">
      <p className="eyebrow mb-2">Browse</p>
      <h1 className="h-display mb-8 text-3xl sm:text-4xl">Categories</h1>
      {catalog.categories.length === 0 ? <p className="card p-10 text-center text-charcoal-700">Categories will appear here once products are published.</p> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.categories.map((c) => (
            <Link key={c.id} href={`/c/${c.slug}/`} className="group card overflow-hidden">
              <div className="aspect-[16/10] overflow-hidden bg-beige-100"><div className="h-full transition duration-500 group-hover:scale-105"><ProductImage refStr={c.image || catalog.products.find((p) => p.categoryId === c.id)?.images[0]} alt={c.name} /></div></div>
              <div className="p-5">
                <h2 className="font-display text-xl font-semibold text-forest-900">{c.name}</h2>
                {c.description && <p className="mt-1 line-clamp-2 text-sm text-charcoal-700">{c.description}</p>}
                <p className="mt-2 text-sm font-semibold text-forest-700">{c.count} product{c.count === 1 ? '' : 's'} →</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
