import jwt from 'jsonwebtoken';
import { beforeAll, describe, expect, it } from 'vitest';
import { config } from '../server/config.js';
import { initDb } from '../server/db.js';
import { rateLimit } from '../server/middleware/rateLimit.js';
import { inlineScriptHashes } from '../server/middleware/security.js';
import { Business } from '../server/models/index.js';
import { sentMails, verificationToken } from '../server/services/mail.js';
import { isPushServiceUrl } from '../shared/push.js';
import express from 'express';
import { app, auth, createCategories, register, request } from './helpers.js';

let categories: Awaited<ReturnType<typeof createCategories>>;

beforeAll(async () => {
  await initDb({ reset: true });
  categories = await createCategories();
});

const linkIn = (mail: { text: string }) => {
  const url = mail.text.match(/https?:\/\/\S+\/verificar-email\?token=\S+/)?.[0];
  if (!url) throw new Error('No verification link in the email');
  return new URL(url).searchParams.get('token')!;
};

describe('email verification', () => {
  it('sends the link on sign-up and confirms the email with it', async () => {
    const before = sentMails.length;
    const res = await request(app).post('/api/auth/register/customer').send({ name: 'Clara Cliente', email: 'clara-verifica@detoke.test', password: 'secreta123' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.emailVerified).toBe(false);

    const mail = sentMails.slice(before).find((m) => m.to === 'clara-verifica@detoke.test');
    expect(mail?.subject).toBe('Confirmá tu email en Detoke');
    expect(mail?.html).toContain('Confirmar mi email');

    const verified = await request(app).post('/api/auth/verify-email').send({ token: linkIn(mail!) });
    expect(verified.status).toBe(200);
    expect(verified.body.data).toEqual({ email: 'clara-verifica@detoke.test', emailVerified: true });

    const me = await request(app).get('/api/auth/me').set(auth(res.body.data.token));
    expect(me.body.data.user.emailVerified).toBe(true);
  });

  it('sends the link to sellers too', async () => {
    const before = sentMails.length;
    const seller = await register(categories.pizzas.id);
    expect(sentMails.slice(before).some((m) => m.to === seller.user.email)).toBe(true);
  });

  it('refuses forged, expired and other-purpose tokens, and links for an old email', async () => {
    const seller = await register(categories.pizzas.id);
    const forged = jwt.sign({ purpose: 'verify-email', id: seller.user.id, email: seller.user.email }, 'otra-clave');
    const expired = jwt.sign({ purpose: 'verify-email', id: seller.user.id, email: seller.user.email }, config.jwtSecret, { expiresIn: -10 });
    const session = jwt.sign({ id: seller.user.id, role: 'seller' }, config.jwtSecret);
    for (const token of [forged, expired, session, 'nada']) {
      const res = await request(app).post('/api/auth/verify-email').send({ token });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('El link no es válido o venció. Pedí uno nuevo desde tu cuenta.');
    }

    const oldLink = verificationToken(seller.user);
    const changed = await request(app).patch('/api/auth/me').set(auth(seller.token)).send({ name: 'Ana Pérez', email: 'ana-nueva@detoke.test' });
    expect(changed.status).toBe(200);
    expect(changed.body.data.emailVerified).toBe(false);
    expect((await request(app).post('/api/auth/verify-email').send({ token: oldLink })).status).toBe(400);
  });

  it('a new email has to be confirmed again', async () => {
    const seller = await register(categories.pizzas.id);
    await request(app).post('/api/auth/verify-email').send({ token: verificationToken(seller.user) });
    const before = sentMails.length;
    const changed = await request(app).patch('/api/auth/me').set(auth(seller.token)).send({ name: 'Ana Pérez', email: `cambiado-${seller.user.id}@detoke.test` });
    expect(changed.body.data.emailVerified).toBe(false);
    const mail = sentMails.slice(before).find((m) => m.to === changed.body.data.email);
    expect((await request(app).post('/api/auth/verify-email').send({ token: linkIn(mail!) })).body.data.emailVerified).toBe(true);
  });

  it('sends the link again on request, only to the account owner', async () => {
    const seller = await register(categories.pizzas.id);
    const before = sentMails.length;
    const res = await request(app).post('/api/auth/me/verify-email').set(auth(seller.token));
    expect(res.body.data).toEqual({ sent: true, emailVerified: false });
    expect(sentMails.length).toBe(before + 1);
    expect((await request(app).post('/api/auth/me/verify-email')).status).toBe(401);

    await request(app).post('/api/auth/verify-email').send({ token: verificationToken(seller.user) });
    const again = await request(app).post('/api/auth/me/verify-email').set(auth(seller.token));
    expect(again.body.data).toEqual({ sent: false, emailVerified: true });
  });
});

describe('sign-in limits', () => {
  it('blocks password guessing on one account after a few failures', async () => {
    const seller = await register(categories.pizzas.id);
    for (let i = 0; i < config.loginRateLimit.perEmail; i++) {
      expect((await request(app).post('/api/auth/login').send({ email: seller.user.email, password: 'incorrecta' })).status).toBe(401);
    }
    const blocked = await request(app).post('/api/auth/login').send({ email: seller.user.email, password: 'secreta123' });
    expect(blocked.status).toBe(429);
    // Other accounts are not affected.
    const other = await register(categories.pizzas.id);
    expect((await request(app).post('/api/auth/login').send({ email: other.user.email, password: 'secreta123' })).status).toBe(200);
  });

  it('counts only failures when asked to, and everything otherwise', async () => {
    const mini = express();
    mini.get('/ok', rateLimit({ windowMs: 60_000, max: 2, message: 'basta', failuresOnly: true }), (_req, res) => res.send('ok'));
    mini.get('/all', rateLimit({ windowMs: 60_000, max: 2, message: 'basta' }), (_req, res) => res.send('ok'));
    for (let i = 0; i < 5; i++) expect((await request(mini).get('/ok')).status).toBe(200);
    expect((await request(mini).get('/all')).status).toBe(200);
    expect((await request(mini).get('/all')).status).toBe(200);
    expect((await request(mini).get('/all')).status).toBe(429);
  });
});

describe('push endpoints', () => {
  it('accepts only the browsers’ push services', () => {
    expect(isPushServiceUrl('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(isPushServiceUrl('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    expect(isPushServiceUrl('https://web.push.apple.com/abc')).toBe(true);
    expect(isPushServiceUrl('https://wns2-par02p.notify.windows.com/w/?token=abc')).toBe(true);
    expect(isPushServiceUrl('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(isPushServiceUrl('https://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isPushServiceUrl('https://fcm.googleapis.com.evil.example/x')).toBe(false);
    expect(isPushServiceUrl('https://evilpush.apple.com/x')).toBe(false);
  });

  it('refuses a subscription to any other address', async () => {
    const res = await request(app).post('/api/push/subscribe').send({ subscription: { endpoint: 'http://localhost:3000/api/health', keys: { p256dh: 'k', auth: 'a' } } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Ese servicio de notificaciones no es válido');
  });
});

describe('public business data', () => {
  it('leaves out the owner and the admin notes', async () => {
    const seller = await register(categories.pizzas.id, 'Pizzería Pública');
    const list = await request(app).get('/api/businesses');
    const listed = list.body.data.find((b: { id: string }) => b.id === seller.business.id);
    const page = await request(app).get(`/api/businesses/${seller.business.slug}`);
    for (const business of [listed, page.body.data]) {
      expect(business.name).toBe('Pizzería Pública');
      for (const field of ['ownerId', 'disabledAt', 'disabledReason', 'membershipPlan', 'membershipPaidUntil']) expect(business).not.toHaveProperty(field);
    }
  });

  it('hides the products of a disabled business', async () => {
    const seller = await register(categories.pizzas.id);
    const product = await request(app).post('/api/products').set(auth(seller.token)).send({ name: 'Muzza', price: 500, productCategoryId: categories.food.id });
    expect(product.status).toBe(201);
    expect((await request(app).get(`/api/products/${product.body.data.id}`)).status).toBe(200);
    await Business.update({ isActive: false }, { where: { id: seller.business.id } });
    expect((await request(app).get(`/api/products/${product.body.data.id}`)).status).toBe(404);
  });
});

describe('security headers', () => {
  it('sends the basic protections', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['permissions-policy']).toContain('camera=()');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('hashes the inline scripts of the page for the CSP', () => {
    const html = '<script>var a = 1;</script><script type="module" src="/x.js"></script>';
    expect(inlineScriptHashes(html)).toEqual(["'sha256-+dZ6udsWxNVoGfScAq7t5IIF5UJb4F6RhjbN6oe1p4w='"]);
  });
});

describe('uploads kept in the database', () => {
  it('stores, serves and deletes an image without touching the disk', async () => {
    const { saveUpload, readUpload, removeUploads } = await import('../server/services/storage.js');
    const { StoredImage } = await import('../server/models/index.js');
    const previous = config.uploadsStorage;
    config.uploadsStorage = 'database';
    try {
      const bytes = Buffer.from('RIFF0000WEBPVP8 fake');
      const stored = await saveUpload('logo-1234abcd.webp', bytes);
      expect(stored).toBe('/data/uploads/logo-1234abcd.webp');
      expect(await StoredImage.count({ where: { name: 'logo-1234abcd.webp' } })).toBe(1);

      const res = await request(app).get(stored);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('image/webp');
      expect(res.headers['cache-control']).toContain('immutable');
      expect(Buffer.compare(res.body, bytes)).toBe(0);

      await removeUploads([stored, '/data/images/seed.jpg', null]);
      expect(await readUpload('logo-1234abcd.webp')).toBeNull();
      expect((await request(app).get(stored)).status).toBe(404);
    } finally {
      config.uploadsStorage = previous;
    }
  });

  it('refuses names it did not create', async () => {
    const { saveUpload } = await import('../server/services/storage.js');
    await expect(saveUpload('../../etc/passwd', Buffer.from('x'))).rejects.toThrow();
    expect((await request(app).get('/data/uploads/..%2F..%2Fpackage.json')).status).toBe(404);
  });
});

describe('search engines and images', () => {
  it('serves robots.txt and a sitemap with the public businesses only', async () => {
    const shown = await register(categories.pizzas.id, 'Pizzería del Mapa');
    const hidden = await register(categories.pizzas.id, 'Pizzería Oculta');
    await Business.update({ isActive: false }, { where: { id: hidden.business.id } });

    const robots = await request(app).get('/robots.txt');
    expect(robots.headers['content-type']).toContain('text/plain');
    expect(robots.text).toContain('Disallow: /dashboard');
    expect(robots.text).toContain(`Sitemap: ${config.appUrl}/sitemap.xml`);

    const sitemap = await request(app).get('/sitemap.xml');
    expect(sitemap.headers['content-type']).toContain('application/xml');
    expect(sitemap.text).toContain(`${config.appUrl}/negocio/${shown.business.slug}`);
    expect(sitemap.text).not.toContain(hidden.business.slug);
  });

  it('sends seed photos as WebP to browsers that accept it', async () => {
    const fs = await import('node:fs');
    const dir = `${config.dataDir}/images`;
    const jpg = fs.readdirSync(dir).find((f) => f.endsWith('.jpg'))!;
    const webp = await request(app).get(`/data/images/${jpg}`).set('Accept', 'image/avif,image/webp,*/*');
    expect(webp.status).toBe(200);
    expect(webp.headers['content-type']).toBe('image/webp');
    expect(webp.headers.vary).toContain('Accept');
    const original = await request(app).get(`/data/images/${jpg}`).set('Accept', 'image/jpeg');
    expect(original.headers['content-type']).toBe('image/jpeg');
    expect((await request(app).get('/data/images/..%2F..%2Fpackage.json').set('Accept', 'image/webp')).status).not.toBe(200);
  });
});
