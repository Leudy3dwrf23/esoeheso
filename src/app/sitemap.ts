import type { MetadataRoute } from 'next';
export const dynamic='force-dynamic';
export default function sitemap():MetadataRoute.Sitemap {
  const origin=process.env.APP_ORIGIN;
  return origin ? ['/','/reservar','/tienda','/promociones'].map(path=>({url:new URL(path,origin).href})) : [];
}
