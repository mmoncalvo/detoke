import { Router } from 'express';
import { fold } from '../../shared/business.js';
import { sortByLocation, toCustomerLocation } from '../../shared/location.js';
import type { SearchResult } from '../../shared/types.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { Business, BusinessCategory, Product } from '../models/index.js';
import { ok } from '../services/response.js';
import { publicBusinessWhere } from '../services/membership.js';

export const searchRoutes = Router();

const LIMIT = 5;

const PLACE = ['city', 'province', 'localityId', 'department', 'latitude', 'longitude'];

/** The searcher's zone from ?zone=<localityId>&lat=&lng= (rounded like a saved zone), or null. */
function zoneOf(query: Record<string, unknown>) {
  if (typeof query.zone !== 'string') return null;
  const latitude = Number(query.lat);
  const longitude = Number(query.lng);
  const hasPoint = query.lat !== undefined && query.lng !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude);
  return toCustomerLocation({ localityId: query.zone, latitude: hasPoint ? latitude : null, longitude: hasPoint ? longitude : null, source: hasPoint ? 'device' : 'list' });
}

// Public: global search across businesses, products and business categories. With ?zone=, nearest first.
searchRoutes.get('/', asyncHandler(async (req, res) => {
  const { q } = req.query;
  const zone = zoneOf(req.query);
  const term = typeof q === 'string' ? fold(q.trim()) : '';
  if (!term) return ok(res, []);

  const [businesses, products, categories] = await Promise.all([
    Business.findAll({ where: publicBusinessWhere(), attributes: ['id', 'name', 'slug', 'logo', 'neighborhood', ...PLACE], include: [{ model: BusinessCategory, attributes: ['name'] }] }),
    Product.findAll({
      where: { isAvailable: true },
      attributes: ['id', 'name', 'price', 'images'],
      include: [{ model: Business, attributes: ['name', 'slug', ...PLACE], where: publicBusinessWhere() }],
    }),
    BusinessCategory.findAll(),
  ]);

  const matches = (text: string) => fold(text).includes(term);
  const results: SearchResult[] = [
    ...categories.filter((c) => matches(c.name)).slice(0, LIMIT).map((c): SearchResult => ({ type: 'category', id: c.id, title: c.name, subtitle: 'Rubro', slug: c.slug, icon: c.icon })),
    ...sortByLocation(businesses.filter((b) => matches(b.name)), zone, (b) => b).items.slice(0, LIMIT).map((b): SearchResult => ({
      type: 'business', id: b.id, title: b.name, subtitle: [b.category?.name, b.neighborhood].filter(Boolean).join(' · '), slug: b.slug, image: b.logo,
    })),
    ...sortByLocation(products.filter((p) => matches(p.name)), zone, (p) => p.business).items.slice(0, LIMIT).map((p): SearchResult => ({
      type: 'product', id: p.id, title: p.name, subtitle: p.business?.name ?? '', slug: p.business?.slug ?? '', image: p.images[0] ?? null, price: p.price,
    })),
  ];

  ok(res, results);
}));
