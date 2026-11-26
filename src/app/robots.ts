import type { MetadataRoute } from 'next';
export const dynamic='force-dynamic';
export default function robots():MetadataRoute.Robots {
  return {rules:{userAgent:'*',allow:'/',disallow:['/admin','/cita','/api']},sitemap:process.env.APP_ORIGIN ? new URL('/sitemap.xml',process.env.APP_ORIGIN).href:undefined};
}
