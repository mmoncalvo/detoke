import { beforeAll, describe, expect, it } from 'vitest';
import { businessZoneFields, distanceKm, findLocality, isOtherCity, localityForPoint, locationLabel, nearestLocality, placeZone, sortByLocation, toCustomerLocation } from '../shared/location.js';
import { backfillBusinessZones } from '../server/services/businessZone.js';
import { DEPARTMENTS, LOCALITIES } from '../shared/uruguay.js';
import { initDb } from '../server/db.js';
import { Business, BusinessCategory } from '../server/models/index.js';
import { app, auth, createCategories, register, request } from './helpers.js';

describe('zone helpers', () => {
  it('has the 19 departments and unique localities in each of them', () => {
    expect(DEPARTMENTS).toHaveLength(19);
    expect(new Set(LOCALITIES.map((l) => l.id)).size).toBe(LOCALITIES.length);
    for (const d of DEPARTMENTS) expect(LOCALITIES.some((l) => l.department === d.code)).toBe(true);
  });

  it('finds the closest locality, and none far from Uruguay', () => {
    expect(nearestLocality({ latitude: -33.533, longitude: -58.21 })?.id).toBe('soriano-dolores');
    expect(nearestLocality({ latitude: -34.91, longitude: -56.16 })?.id).toBe('montevideo-montevideo');
    expect(nearestLocality({ latitude: -34.6, longitude: -58.38 })).toBeNull(); // Buenos Aires
    expect(Math.round(distanceKm(findLocality('soriano-dolores')!, findLocality('montevideo-montevideo')!))).toBeGreaterThan(200);
  });

  it('labels and rounds the zone', () => {
    const zone = toCustomerLocation({ localityId: 'soriano-dolores', latitude: -33.53412, longitude: -58.21789, source: 'device' })!;
    expect(zone).toMatchObject({ locality: 'Dolores', department: 'SO', latitude: -33.53, longitude: -58.22 });
    expect(locationLabel(zone)).toBe('Dolores, Soriano');
    expect(locationLabel({ locality: 'Montevideo', department: 'MO' })).toBe('Montevideo');
    expect(toCustomerLocation({ localityId: 'soriano-dolores', latitude: -33.5, longitude: -58.2, source: 'list' })).toMatchObject({ latitude: null, longitude: null });
    expect(toCustomerLocation({ localityId: 'nowhere', latitude: null, longitude: null, source: 'list' })).toBeNull();
  });
});

describe('isOtherCity', () => {
  const dolores = toCustomerLocation({ localityId: 'soriano-dolores', latitude: null, longitude: null, source: 'list' })!;
  it('is another city only in another department and far away, and never without a zone or a known place', () => {
    expect(isOtherCity(dolores, businessZoneFields('montevideo-montevideo'))).toBe(true);
    expect(isOtherCity(dolores, businessZoneFields('soriano-dolores'))).toBe(false);
    expect(isOtherCity(null, businessZoneFields('montevideo-montevideo'))).toBe(false);
    expect(isOtherCity(dolores, {})).toBe(false);
  });
});

describe('PUT /api/auth/me/location', () => {
  let token: string;

  beforeAll(async () => {
    await initDb({ reset: true });
    const res = await request(app).post('/api/auth/register/customer').send({ name: 'Clara Cliente', email: 'zona@detoke.test', password: 'secreta123' });
    token = res.body.data.token;
  });

  it('saves the zone in the account, returns it on sign-in and clears it', async () => {
    const res = await request(app).put('/api/auth/me/location').set(auth(token))
      .send({ location: { localityId: 'soriano-dolores', latitude: -33.53412, longitude: -58.21789, source: 'device' } });
    expect(res.status).toBe(200);
    expect(res.body.data.location).toMatchObject({ localityId: 'soriano-dolores', locality: 'Dolores', department: 'SO', latitude: -33.53, longitude: -58.22, source: 'device' });

    const me = await request(app).get('/api/auth/me').set(auth(token));
    expect(me.body.data.user.location.localityId).toBe('soriano-dolores');

    const cleared = await request(app).put('/api/auth/me/location').set(auth(token)).send({ location: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.location).toBeNull();
  });

  it('rejects unknown localities, positions far from the locality and anonymous requests', async () => {
    const put = (body: object) => request(app).put('/api/auth/me/location').set(auth(token)).send(body);
    expect((await put({ location: { localityId: 'nowhere', latitude: null, longitude: null, source: 'list' } })).status).toBe(400);
    expect((await put({ location: { localityId: 'soriano-dolores', latitude: -34.9, longitude: -56.16, source: 'device' } })).status).toBe(400);
    expect((await put({ location: { localityId: 'soriano-dolores', latitude: -33.5, longitude: null, source: 'device' } })).status).toBe(400);
    expect((await put({})).status).toBe(400);
    expect((await request(app).put('/api/auth/me/location').send({ location: null })).status).toBe(401);
  });
});

describe('nearness', () => {
  const dolores = toCustomerLocation({ localityId: 'soriano-dolores', latitude: null, longitude: null, source: 'list' })!;
  const places = {
    mercedes: { city: 'Mercedes', province: 'Soriano', latitude: -33.25, longitude: -58.03 },
    dolores: { city: 'Dolores', province: 'Soriano', latitude: -33.53, longitude: -58.21 },
    montevideo: { city: 'Montevideo', province: 'Montevideo', latitude: -34.9, longitude: -56.16 },
    salto: { city: 'Salto', province: 'Departamento de Salto', latitude: null, longitude: null },
    unknown: { city: null, province: null, latitude: null, longitude: null },
  };

  it('finds the zone of a business from its texts or its point', () => {
    expect(placeZone(places.dolores)).toMatchObject({ localityId: 'soriano-dolores', department: 'SO' });
    expect(placeZone(places.salto)).toMatchObject({ localityId: 'salto-salto', department: 'SA' });
    expect(placeZone({ city: 'Un pueblito', province: null, latitude: -33.52, longitude: -58.2 })).toMatchObject({ localityId: 'soriano-dolores', department: 'SO' });
    expect(placeZone({ city: 'La Paloma', province: 'Rocha', latitude: null, longitude: null }).localityId).toBe('rocha-la-paloma');
    expect(placeZone(places.unknown)).toEqual({ localityId: null, department: null, point: null });
  });

  it('puts the same locality first, then nearby, then other cities by distance', () => {
    const list = [places.unknown, places.montevideo, places.salto, places.mercedes, places.dolores];
    const { items, nearCount } = sortByLocation(list, dolores, (p) => p);
    expect(items).toEqual([places.dolores, places.mercedes, places.salto, places.montevideo, places.unknown]);
    expect(nearCount).toBe(2);
    expect(sortByLocation(list, null, (p) => p)).toEqual({ items: list, nearCount: list.length });
  });
});

describe('search near a zone', () => {
  it('lists the nearest businesses first', async () => {
    const { pizzas } = await createCategories().catch(async () => ({ pizzas: (await BusinessCategory.findOne({ where: { slug: 'pizzeria' } }))! }));
    const far = await register(pizzas.id, 'Pizza Lejos');
    const near = await register(pizzas.id, 'Pizza Cerca');
    await Business.update({ city: 'Montevideo', province: 'Montevideo', latitude: -34.9, longitude: -56.16 }, { where: { id: far.business.id } });
    await Business.update({ city: 'Dolores', province: 'Soriano', latitude: -33.53, longitude: -58.21 }, { where: { id: near.business.id } });

    const names = async (extra: string) => (await request(app).get(`/api/search?q=pizza${extra}`)).body.data.filter((r: { type: string }) => r.type === 'business').map((r: { title: string }) => r.title);
    expect(await names('&zone=soriano-dolores')).toEqual(['Pizza Cerca', 'Pizza Lejos']);
    expect(await names('&zone=montevideo-montevideo&lat=-34.9&lng=-56.17')).toEqual(['Pizza Lejos', 'Pizza Cerca']);
    expect((await request(app).get('/api/search?q=pizza&zone=nowhere')).status).toBe(200);
  });
});

describe('business location from the shared list', () => {
  it('fills city, province and department from the locality and checks the map point', async () => {
    const { pizzas } = await createCategories().catch(async () => ({ pizzas: (await BusinessCategory.findOne({ where: { slug: 'pizzeria' } }))! }));
    const seller = await register(pizzas.id, 'Pizza Dolores');
    const put = (body: object) => request(app).put('/api/businesses/me').set(auth(seller.token)).send(body);

    const ok = await put({ localityId: 'soriano-dolores', address: 'Asencio 1234', latitude: -33.533, longitude: -58.214, city: 'Otra', province: 'Otra' });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ localityId: 'soriano-dolores', department: 'SO', city: 'Dolores', province: 'Soriano', address: 'Asencio 1234' });

    expect((await put({ localityId: 'nowhere' })).status).toBe(400);
    expect((await put({ localityId: null })).status).toBe(400); // keeps an address and a point
    expect((await put({ localityId: 'montevideo-montevideo' })).status).toBe(400); // the point is in Dolores
    expect((await put({ localityId: null, address: null, latitude: null, longitude: null })).body.data).toMatchObject({ localityId: null, department: null, city: null });
    expect((await put({ tagline: 'Sin tocar la ubicación' })).status).toBe(200);
  });

  it('places businesses saved with free text when the server starts', async () => {
    const { pizzas } = await createCategories().catch(async () => ({ pizzas: (await BusinessCategory.findOne({ where: { slug: 'pizzeria' } }))! }));
    const old = await register(pizzas.id, 'Pizza Vieja');
    const lost = await register(pizzas.id, 'Pizza Perdida');
    await Business.update({ city: 'Colonia del Sacramento', province: 'Departamento de Colonia' }, { where: { id: old.business.id } });
    await Business.update({ city: 'Rosario', province: 'Santa Fe', latitude: -32.95, longitude: -60.65 }, { where: { id: lost.business.id } });
    await backfillBusinessZones();
    expect((await Business.findByPk(old.business.id))!.toJSON()).toMatchObject({ localityId: 'colonia-colonia-del-sacramento', department: 'CO', city: 'Colonia del Sacramento', province: 'Colonia' });
    expect((await Business.findByPk(lost.business.id))!.localityId).toBeNull();
  });

  it('picks the locality of a map point inside the department the map names', () => {
    expect(localityForPoint({ latitude: -33.53, longitude: -58.21 })?.locality.id).toBe('soriano-dolores');
    expect(localityForPoint({ latitude: -34.84, longitude: -54.64 }, 'Maldonado')?.locality.id).toBe('maldonado-jose-ignacio');
    expect(localityForPoint({ latitude: -32.95, longitude: -60.65 })).toBeNull();
    expect(businessZoneFields('rocha-la-pedrera')).toEqual({ localityId: 'rocha-la-pedrera', department: 'RO', city: 'La Pedrera', province: 'Rocha' });
  });
});
