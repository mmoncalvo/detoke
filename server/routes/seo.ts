// robots.txt and sitemap.xml for search engines. Every address comes from APP_URL.
import { Router } from 'express';
import { config } from '../config.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { Business } from '../models/index.js';
import { publicBusinessWhere } from '../services/membership.js';

export const seoRoutes = Router();

/** Pages that are private to someone or only make sense with a session. */
const PRIVATE_PATHS = ['/api/', '/dashboard', '/checkout', '/pedido/', '/mis-pedidos', '/mi-cuenta', '/login', '/register', '/auth/', '/verificar-email'];
const PUBLIC_PAGES = ['/', '/explorar', '/nosotros', '/contact'];

seoRoutes.get('/robots.txt', (_req, res) => {
  const lines = ['User-agent: *', 'Allow: /', ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`), '', `Sitemap: ${config.appUrl}/sitemap.xml`];
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(`${lines.join('\n')}\n`);
});

const escapeXml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

seoRoutes.get('/sitemap.xml', asyncHandler(async (_req, res) => {
  const businesses = await Business.findAll({ where: publicBusinessWhere(), attributes: ['slug', 'updatedAt'], order: [['name', 'ASC']] });
  const urls = [
    ...PUBLIC_PAGES.map((p) => `  <url><loc>${escapeXml(`${config.appUrl}${p === '/' ? '/' : p}`)}</loc></url>`),
    ...businesses.map((b) => `  <url><loc>${escapeXml(`${config.appUrl}/negocio/${encodeURIComponent(b.slug)}`)}</loc><lastmod>${b.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`),
  ];
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}));
