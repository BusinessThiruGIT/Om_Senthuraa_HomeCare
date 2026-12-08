/** Static export: the whole site is plain HTML/JS served from a CDN (Cloudflare Pages). */
const nextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true }, // images are pre-optimised by scripts/sync-images.mjs
  reactStrictMode: true,
  poweredByHeader: false
};
export default nextConfig;
