import { imageFor } from '@/lib/images';
import { IconLeaf } from './Icons';

/**
 * Responsive product photo (WebP with JPEG fallback, lazy by default).
 * When a photo has not been exported yet, shows a branded placeholder, never a stock photo.
 */
export default function ProductImage({ refStr, alt, sizes = '(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw', priority = false, className = '', fit = 'cover' }:
  { refStr?: string; alt: string; sizes?: string; priority?: boolean; className?: string; fit?: 'cover' | 'contain' }) {
  const img = imageFor(refStr);
  if (!img) {
    return (
      <div className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-sage-100 to-beige-200 text-sage-600 ${className}`} role="img" aria-label={alt + ' (photo coming soon)'}>
        <IconLeaf className="h-9 w-9 opacity-70" />
        <span className="px-3 text-center font-display text-sm text-forest-800/70">{alt}</span>
      </div>
    );
  }
  return (
    <picture>
      {img.srcSet && <source type="image/webp" srcSet={img.srcSet} sizes={sizes} />}
      {img.jpgSrcSet && <source type="image/jpeg" srcSet={img.jpgSrcSet} sizes={sizes} />}
      <img src={img.src} alt={alt} width={img.width} height={img.height} loading={priority ? 'eager' : 'lazy'} decoding="async"
        fetchPriority={priority ? 'high' : 'auto'} className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${className}`} />
    </picture>
  );
}
