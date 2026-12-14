// The customer's zone: a locality of Uruguay, chosen from the list or found from the device's position.
import { DEPARTMENTS, LOCALITIES, type DepartmentCode, type Locality } from './uruguay.js';

export type LocationSource = 'device' | 'list';

export interface CustomerLocation {
  localityId: string;
  locality: string;
  department: DepartmentCode;
  /** Rounded to about 1 km. Only when it came from the device; null when picked from the list. */
  latitude: number | null;
  longitude: number | null;
  source: LocationSource;
  /** ISO date of the last change. */
  updatedAt: string;
}

/** What the browser sends; the server fills the names and the date from the list. */
export interface LocationInput {
  localityId: string;
  latitude: number | null;
  longitude: number | null;
  source: LocationSource;
}

/** A device position farther than this from every locality is not used (probably outside Uruguay). */
export const MAX_DEVICE_DISTANCE_KM = 50;

/** Two decimals of a degree: about 1 km, enough to sort by distance without keeping where the person is. */
export const roundCoordinate = (n: number) => Math.round(n * 100) / 100;

const byId = new Map(LOCALITIES.map((l) => [l.id, l]));
const departmentNames = new Map<string, string>(DEPARTMENTS.map((d) => [d.code, d.name]));

export const findLocality = (id: string): Locality | undefined => byId.get(id);
export const departmentName = (code: string) => departmentNames.get(code) ?? '';

/** Great-circle distance in km (haversine). */
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The closest locality to a point, or null when none is within MAX_DEVICE_DISTANCE_KM. */
export function nearestLocality(point: { latitude: number; longitude: number }): Locality | null {
  let best: Locality | null = null;
  let bestKm = Infinity;
  for (const locality of LOCALITIES) {
    const km = distanceKm(point, locality);
    if (km < bestKm) {
      best = locality;
      bestKm = km;
    }
  }
  return bestKm <= MAX_DEVICE_DISTANCE_KM ? best : null;
}

/** "Dolores, Soriano"; just "Montevideo" when the locality is named like its department. */
export function locationLabel(location: { locality: string; department: string }) {
  const department = departmentName(location.department);
  return !department || department === location.locality ? location.locality : `${location.locality}, ${department}`;
}

/** The full record for a valid input, or null when the locality does not exist. */
export function toCustomerLocation(input: LocationInput, now = new Date()): CustomerLocation | null {
  const locality = findLocality(input.localityId);
  if (!locality) return null;
  const hasPoint = input.source === 'device' && input.latitude != null && input.longitude != null;
  return {
    localityId: locality.id,
    locality: locality.name,
    department: locality.department,
    latitude: hasPoint ? roundCoordinate(input.latitude!) : null,
    longitude: hasPoint ? roundCoordinate(input.longitude!) : null,
    source: input.source,
    updatedAt: now.toISOString(),
  };
}

// ------------------------------------------------------------------ nearness (businesses and products)

/** A business's place as it is stored: free text from the geocoder, and its map point if set. */
export interface Placeable {
  /** Set for businesses saved with the shared list; then the texts are not needed. */
  localityId?: string | null;
  city?: string | null;
  province?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface PlaceZone {
  localityId: string | null;
  department: DepartmentCode | null;
  point: { latitude: number; longitude: number } | null;
}

/** Same locality, then nearby (same department or within this distance), then the rest ("Otras ciudades"). */
export const NEARBY_KM = 30;

export const foldName = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^departamento de /, '').trim();
const departmentByName = new Map<string, DepartmentCode>(DEPARTMENTS.map((d) => [foldName(d.name), d.code]));

/**
 * The locality and department of a business, from its city and province (free text) or, when those
 * do not match the list, from the closest locality to its map point.
 */
export function placeZone(place: Placeable): PlaceZone {
  const hasPoint = place.latitude != null && place.longitude != null;
  const point = hasPoint ? { latitude: Number(place.latitude), longitude: Number(place.longitude) } : null;
  const listed = place.localityId ? findLocality(place.localityId) : undefined;
  if (listed) return { localityId: listed.id, department: listed.department, point: point ?? { latitude: listed.latitude, longitude: listed.longitude } };
  let department: DepartmentCode | null = place.province ? departmentByName.get(foldName(place.province)) ?? null : null;

  const city = place.city ? foldName(place.city) : '';
  let candidates = city ? LOCALITIES.filter((l) => foldName(l.name) === city && (!department || l.department === department)) : [];
  // A namesake far from the map point is another place (Rosario, Santa Fe is not Rosario, Colonia).
  if (point) candidates = candidates.filter((l) => distanceKm(point, l) <= MAX_DEVICE_DISTANCE_KM).sort((a, b) => distanceKm(point, a) - distanceKm(point, b));
  let locality: Locality | null = candidates[0] ?? null;
  if (!locality && point) {
    const near = nearestLocality(point);
    if (near && (!department || near.department === department)) locality = near;
  }
  department ??= locality?.department ?? null;
  return { localityId: locality?.id ?? null, department, point: point ?? (locality ? { latitude: locality.latitude, longitude: locality.longitude } : null) };
}

/** Where the customer is, for distances: their rounded position, or the center of their locality. */
export function customerPoint(location: CustomerLocation) {
  if (location.latitude != null && location.longitude != null) return { latitude: location.latitude, longitude: location.longitude };
  const locality = findLocality(location.localityId);
  return locality ? { latitude: locality.latitude, longitude: locality.longitude } : null;
}

/** 0 = same locality, 1 = nearby, 2 = another city; with the distance when both points are known. */
export function nearness(location: CustomerLocation, place: Placeable): { tier: 0 | 1 | 2; km: number | null } {
  const zone = placeZone(place);
  const from = customerPoint(location);
  const km = from && zone.point ? distanceKm(from, zone.point) : null;
  if (zone.localityId === location.localityId) return { tier: 0, km };
  if (zone.department === location.department || (km != null && km <= NEARBY_KM)) return { tier: 1, km };
  return { tier: 2, km };
}

/**
 * Whether a place is in another city for the customer: the "Otras ciudades" of Explorar (another department
 * and farther than NEARBY_KM). False without a zone, or when where the place is is not known.
 */
export function isOtherCity(location: CustomerLocation | null | undefined, place: Placeable): boolean {
  if (!location) return false;
  const zone = placeZone(place);
  if (!zone.localityId && !zone.department && !zone.point) return false;
  return nearness(location, place).tier === 2;
}

/**
 * Items of the customer's locality first (in their current order), then nearby ones and then the rest,
 * each by distance (unknown places last). nearCount = how many come before "Otras ciudades".
 * Without a zone, the items stay as they are.
 */
export function sortByLocation<T>(items: T[], location: CustomerLocation | null, placeOf: (item: T) => Placeable | null | undefined): { items: T[]; nearCount: number } {
  if (!location) return { items, nearCount: items.length };
  const ranked = items.map((item, index) => {
    const place = placeOf(item);
    return { item, index, ...(place ? nearness(location, place) : { tier: 2 as const, km: null }) };
  });
  ranked.sort((a, b) => a.tier - b.tier
    || (a.tier === 0 ? 0 : (a.km ?? Infinity) - (b.km ?? Infinity))
    || a.index - b.index);
  return { items: ranked.map((r) => r.item), nearCount: ranked.filter((r) => r.tier < 2).length };
}

// ------------------------------------------------------------------ business location (the dashboard form)

/** Beyond this, a business's locality is still picked from its map point, with a notice to check it. */
export const FAR_LOCALITY_KM = 10;

/** The fields a business stores for its locality: the key, its department and their names. */
export function businessZoneFields(localityId: string | null) {
  const locality = localityId ? findLocality(localityId) : undefined;
  return {
    localityId: locality?.id ?? null,
    department: locality?.department ?? null,
    city: locality?.name ?? null,
    province: locality ? departmentName(locality.department) : null,
  };
}

/** The department named by a geocoder ("Soriano", "Departamento de Soriano"), if it is one of the 19. */
export const departmentFromText = (text: string | null | undefined): DepartmentCode | null => (text ? departmentByName.get(foldName(text)) ?? null : null);

/**
 * The locality for a map point: the closest of the list, inside the department the map service names when
 * it names one (points near a border). null when the point is far from every locality (outside Uruguay).
 */
export function localityForPoint(point: { latitude: number; longitude: number }, departmentText?: string | null): { locality: Locality; km: number } | null {
  const department = departmentFromText(departmentText);
  let best: Locality | null = null;
  let bestKm = Infinity;
  for (const locality of LOCALITIES) {
    if (department && locality.department !== department) continue;
    const km = distanceKm(point, locality);
    if (km < bestKm) {
      best = locality;
      bestKm = km;
    }
  }
  if (best && bestKm <= MAX_DEVICE_DISTANCE_KM) return { locality: best, km: bestKm };
  // The named department had nothing near: fall back to the whole list.
  if (department) return localityForPoint(point, null);
  return null;
}
