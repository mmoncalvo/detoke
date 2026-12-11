// The locality of a business, from the shared list (shared/uruguay.ts), as the buyer's zone uses it.
import { Op } from 'sequelize';
import { businessZoneFields, distanceKm, findLocality, MAX_DEVICE_DISTANCE_KM, placeZone } from '../../shared/location.js';
import { HttpError } from '../middleware/errorHandler.js';
import { Business } from '../models/index.js';

type LocationUpdate = {
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  localityId?: string | null;
};

const LOCATION_KEYS = ['address', 'latitude', 'longitude', 'localityId'] as const;

/**
 * Checks a change of the business location and fills city, province and department from the locality.
 * An address or a map point needs a locality, and the point has to be near it.
 */
export function resolveBusinessLocation<T extends LocationUpdate>(data: T, current: Business | null): T & Partial<ReturnType<typeof businessZoneFields>> {
  if (!LOCATION_KEYS.some((key) => key in data)) return data;
  const pick = <K extends keyof LocationUpdate>(key: K) => (key in data ? data[key] ?? null : current?.[key] ?? null);
  const localityId = pick('localityId');
  const address = pick('address');
  const latitude = pick('latitude');
  const longitude = pick('longitude');

  if (!localityId && (address || latitude != null)) throw new HttpError(400, 'Elegí el departamento y la localidad de tu negocio');
  const locality = localityId ? findLocality(localityId) : undefined;
  if (locality && latitude != null && longitude != null && distanceKm(locality, { latitude: Number(latitude), longitude: Number(longitude) }) > MAX_DEVICE_DISTANCE_KM) {
    throw new HttpError(400, `El punto del mapa está lejos de ${locality.name}. Revisá el mapa o la localidad.`);
  }
  return { ...data, ...businessZoneFields(localityId) };
}

/**
 * Businesses saved before the list (free-text city and province): find their locality from those texts
 * or their map point. Safe to run on every start; the ones it cannot place stay without locality.
 */
export async function backfillBusinessZones() {
  const pending = await Business.findAll({
    where: { localityId: null, [Op.or]: [{ city: { [Op.ne]: null } }, { province: { [Op.ne]: null } }, { latitude: { [Op.ne]: null } }] },
    attributes: ['id', 'name', 'city', 'province', 'latitude', 'longitude', 'localityId'],
  });
  const unplaced: string[] = [];
  for (const business of pending) {
    const zone = placeZone(business);
    if (zone.localityId) await business.update(businessZoneFields(zone.localityId));
    else unplaced.push(`${business.name} (${[business.city, business.province].filter(Boolean).join(', ') || 'sin texto'})`);
  }
  if (unplaced.length) console.warn(`[zones] ${unplaced.length} negocios sin localidad: ${unplaced.join('; ')}`);
  return { placed: pending.length - unplaced.length, unplaced: unplaced.length };
}
