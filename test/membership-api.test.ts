import bcrypt from 'bcryptjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initDb } from '../server/db.js';
import { signToken } from '../server/middleware/requireAuth.js';
import { AdminAction, Business, MembershipPayment, Product, User } from '../server/models/index.js';
import { addDays, addMonths, today } from '../shared/membership.js';
import { metaForPath } from '../server/services/pageMeta.js';
import { app, auth, createCategories, register, request } from './helpers.js';

let categories: Awaited<ReturnType<typeof createCategories>>;
let adminToken: string;

beforeAll(async () => {
  await initDb({ reset: true });
  categories = await createCategories();
  const admin = await User.create({ email: 'admin-membresias@detoke.test', name: 'Admin Membresías', passwordHash: await bcrypt.hash('secreta123', 4), role: 'admin' });
  adminToken = signToken(admin);
});

async function shop(name: string, paidUntil: string | null) {
  const seller = await register(categories.pizzas.id, name, { paid: false });
  await Business.update({ deliveryOptions: ['pickup'], paymentMethods: ['cash'], membershipPaidUntil: paidUntil, membershipPlan: paidUntil ? 'monthly' : null }, { where: { id: seller.business.id } });
  const product = await Product.create({ businessId: seller.business.id, name: `Pizza ${name}`, slug: `pizza-${seller.business.slug}`, price: 500 });
  return { ...seller, product };
}

type Shop = Awaited<ReturnType<typeof shop>>;
const order = (s: Shop) => request(app).post('/api/orders').send({ businessId: s.business.id, items: [{ productId: s.product.id, quantity: 1 }], fulfillment: 'pickup', paymentMethod: 'cash', customerName: 'Cliente', customerPhone: '099 111 222' });
const listed = async (s: Shop) => (await request(app).get('/api/businesses')).body.data.some((b: { id: string }) => b.id === s.business.id);
const pay = (s: Shop, body: Record<string, unknown> = {}) =>
  request(app).post(`/api/admin/businesses/${s.business.id}/membership/payments`).set(auth(adminToken)).send({ plan: 'monthly', method: 'cash', amount: 1250, paidAt: today(), ...body });

describe('membership: visibility and orders', () => {
  it('a new business without a payment is hidden and refuses orders, but the owner keeps the panel', async () => {
    const s = await shop('Pizzería Nueva', null);
    expect(await listed(s)).toBe(false);
    expect((await request(app).get(`/api/businesses/${s.business.slug}`)).status).toBe(404);
    expect((await request(app).get('/api/products').query({ businessId: s.business.id })).body.data).toHaveLength(0);
    expect(JSON.stringify((await request(app).get('/api/search').query({ q: 'nueva' })).body.data)).not.toContain('Pizzería Nueva');
    expect((await order(s)).status).toBe(409);

    const me = await request(app).get('/api/auth/me').set(auth(s.token));
    expect(me.status).toBe(200);
    expect(me.body.data.business.membership).toMatchObject({ status: 'suspended', paidUntil: null });
    expect((await request(app).get('/api/businesses/me').set(auth(s.token))).body.data.membership.status).toBe('suspended');
  });

  it('an overdue business (within the grace days) is still visible and takes orders', async () => {
    const s = await shop('Pizzería Atrasada', addDays(today(), -3));
    expect(await listed(s)).toBe(true);
    expect((await order(s)).status).toBe(201);
    const me = await request(app).get('/api/auth/me').set(auth(s.token));
    expect(me.body.data.business.membership).toMatchObject({ status: 'overdue', daysLeft: -3 });
  });

  it('past the grace days it is suspended', async () => {
    const s = await shop('Pizzería Suspendida', addDays(today(), -8));
    expect(await listed(s)).toBe(false);
    expect((await order(s)).status).toBe(409);
  });

  it('a suspended business leaves every public place: category counts, product links, saved carts and previews', async () => {
    const s = await shop('Panadería Suspendida', addDays(today(), -3));
    await Business.update({ businessCategoryId: categories.bakery.id }, { where: { id: s.business.id } });
    const bakeryCount = async () => (await request(app).get('/api/business-categories')).body.data.find((c: { id: string }) => c.id === categories.bakery.id).businessCount;
    const buyer = await request(app).post('/api/auth/register/customer').send({ name: 'Compradora', email: 'compradora-membresia@detoke.test', password: 'secreta123' });
    const buyerAuth = auth(buyer.body.data.token);
    await request(app).put('/api/auth/me/cart').set(buyerAuth).send({ items: [{ productId: s.product.id, quantity: 1 }] });
    const placed = await order(s);
    expect(placed.status).toBe(201);
    const orderPath = `/pedido/${placed.body.data.order.publicCode}`;

    // Overdue (within the grace days): still everywhere.
    expect(await bakeryCount()).toBe(1);
    expect((await request(app).get(`/api/products/${s.product.id}`)).status).toBe(200);
    expect((await request(app).get('/api/auth/me/cart').set(buyerAuth)).body.data).toHaveLength(1);
    expect((await metaForPath(orderPath))?.image).toContain(`/api/og/business/${s.business.slug}.jpg`);

    // Suspended: gone from all of them; the order preview falls back to the site image.
    await Business.update({ membershipPaidUntil: addDays(today(), -8) }, { where: { id: s.business.id } });
    expect(await bakeryCount()).toBe(0);
    expect((await request(app).get(`/api/products/${s.product.id}`)).status).toBe(404);
    expect((await request(app).get('/api/auth/me/cart').set(buyerAuth)).body.data).toHaveLength(0);
    expect((await metaForPath(orderPath))?.image).toContain('/api/og/site.jpg');
  });

  it('public responses never include the membership', async () => {
    const s = await shop('Pizzería Privada', addDays(today(), 30));
    const page = await request(app).get(`/api/businesses/${s.business.slug}`);
    expect(page.status).toBe(200);
    expect(page.body.data).not.toHaveProperty('membershipPaidUntil');
    expect(page.body.data).not.toHaveProperty('membership');
    const list = (await request(app).get('/api/businesses')).body.data.find((b: { id: string }) => b.id === s.business.id);
    expect(list).not.toHaveProperty('membershipPaidUntil');
    const created = await order(s);
    expect(created.body.data.order.business).not.toHaveProperty('membershipPaidUntil');
    expect(created.body.data.order.business.isActive).toBe(true);
  });
});

describe('membership: payments', () => {
  it('a payment on a suspended business starts today and makes it visible again', async () => {
    const s = await shop('Pizzería Vuelve', addDays(today(), -20));
    const res = await pay(s);
    expect(res.status).toBe(201);
    expect(res.body.data.payment).toMatchObject({ periodFrom: today(), periodUntil: addDays(addMonths(today(), 1), -1), previousPaidUntil: addDays(today(), -20), registeredByName: 'Admin Membresías', amount: 1250, method: 'cash' });
    expect(res.body.data.membership).toMatchObject({ status: 'active', plan: 'monthly' });
    expect(await listed(s)).toBe(true);
    expect((await order(s)).status).toBe(201);
    expect(await AdminAction.count({ where: { targetBusinessId: s.business.id, action: 'membership.payment' } })).toBe(1);
  });

  it('a payment while overdue continues from the paid-until date; an annual one adds 12 months', async () => {
    const paidUntil = addDays(today(), -3);
    const s = await shop('Pizzería Renueva', paidUntil);
    const first = await pay(s);
    expect(first.body.data.payment).toMatchObject({ periodFrom: addDays(paidUntil, 1), periodUntil: addDays(addMonths(addDays(paidUntil, 1), 1), -1) });
    const second = await pay(s, { plan: 'annual', amount: 12000, method: 'transfer' });
    const from = addDays(first.body.data.payment.periodUntil, 1);
    expect(second.body.data.payment).toMatchObject({ periodFrom: from, periodUntil: addDays(addMonths(from, 12), -1), plan: 'annual' });
    expect(second.body.data.membership.plan).toBe('annual');
    expect(second.body.data.payments).toHaveLength(2);
    expect(second.body.data.payments[0].id).toBe(second.body.data.payment.id);

    const history = await request(app).get(`/api/admin/businesses/${s.business.id}/membership`).set(auth(adminToken));
    expect(history.body.data.payments).toHaveLength(2);
    expect(history.body.data.membership.paidUntil).toBe(second.body.data.payment.periodUntil);
  });

  it('only the latest payment can be deleted, and it restores the previous date', async () => {
    const paidUntil = addDays(today(), 5);
    const s = await shop('Pizzería Error', paidUntil);
    const first = (await pay(s)).body.data.payment;
    const second = (await pay(s)).body.data.payment;
    const url = (id: string) => `/api/admin/businesses/${s.business.id}/membership/payments/${id}`;
    expect((await request(app).delete(url(first.id)).set(auth(adminToken))).status).toBe(409);
    const undo = await request(app).delete(url(second.id)).set(auth(adminToken));
    expect(undo.status).toBe(200);
    expect(undo.body.data.membership.paidUntil).toBe(first.periodUntil);
    const undoFirst = await request(app).delete(url(first.id)).set(auth(adminToken));
    expect(undoFirst.body.data.membership).toMatchObject({ paidUntil, plan: 'monthly' });
    expect(await MembershipPayment.count({ where: { businessId: s.business.id } })).toBe(0);
  });

  it('the owner sees their membership and payments, without the admin notes', async () => {
    const s = await shop('Pizzería Dueña', null);
    await pay(s, { note: 'Nota interna' });
    const res = await request(app).get('/api/businesses/me/membership').set(auth(s.token));
    expect(res.status).toBe(200);
    expect(res.body.data.membership.status).toBe('active');
    expect(res.body.data.payments).toHaveLength(1);
    expect(res.body.data.payments[0]).toMatchObject({ plan: 'monthly', amount: 1250, method: 'cash', periodFrom: today() });
    expect(res.body.data.payments[0]).not.toHaveProperty('note');
    expect(res.body.data.payments[0]).not.toHaveProperty('registeredByName');
  });

  it('validates the payment and is admin only', async () => {
    const s = await shop('Pizzería Valida', null);
    expect((await pay(s, { amount: 0 })).status).toBe(400);
    expect((await pay(s, { plan: 'weekly' })).status).toBe(400);
    expect((await pay(s, { method: 'card' })).status).toBe(400);
    expect((await pay(s, { paidAt: '2026-02-30' })).status).toBe(400);
    const future = await pay(s, { paidAt: addDays(today(), 1) });
    expect(future.status).toBe(400);
    expect(future.body.error).toMatch(/posterior a hoy/);
    const asOwner = await request(app).post(`/api/admin/businesses/${s.business.id}/membership/payments`).set(auth(s.token)).send({ plan: 'monthly', method: 'cash', amount: 1250, paidAt: today() });
    expect(asOwner.status).toBe(403);
    expect(await MembershipPayment.count({ where: { businessId: s.business.id } })).toBe(0);
  });

  it('the admin list shows and filters by membership', async () => {
    const due = await shop('Pizzería Por Vencer', addDays(today(), 3));
    const list = (status: string) => request(app).get('/api/admin/users').query({ membership: status, limit: 100 }).set(auth(adminToken));
    const names = async (status: string) => (await list(status)).body.data.items.map((a: { business: { name: string } }) => a.business.name);
    expect(await names('dueSoon')).toContain('Pizzería Por Vencer');
    expect(await names('active')).toContain('Pizzería Por Vencer');
    expect(await names('suspended')).toContain('Pizzería Nueva');
    expect(await names('suspended')).not.toContain('Pizzería Por Vencer');
    expect(await names('overdue')).toContain('Pizzería Atrasada');
    const account = (await list('dueSoon')).body.data.items.find((a: { business: { id: string } }) => a.business.id === due.business.id);
    expect(account.business.membership).toMatchObject({ status: 'active', dueSoon: true, daysLeft: 3 });
  });

  it('deleting a business deletes its payments', async () => {
    const s = await shop('Pizzería Cierra', null);
    await pay(s);
    expect((await request(app).delete(`/api/admin/businesses/${s.business.id}`).set(auth(adminToken))).status).toBe(200);
    expect(await MembershipPayment.count({ where: { businessId: s.business.id } })).toBe(0);
  });
});
