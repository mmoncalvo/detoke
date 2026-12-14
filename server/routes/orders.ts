import { Router } from 'express';
import { Op, UniqueConstraintError, type WhereOptions } from 'sequelize';
import { canTransition, CUSTOMER_CANCEL_REASON, customerCancelFrom, FINAL_STATUSES, type OrderItem, type OrderStatus } from '../../shared/orders.js';
import { claimOrdersSchema, orderCreateSchema, orderStatusSchema } from '../../shared/schemas.js';
import { config } from '../config.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { currentBusiness, currentUser, optionalUser, requireAuth } from '../middleware/requireAuth.js';
import { Business, Order, Product } from '../models/index.js';
import { newPublicCode, oneAtATime, ORDER_BUSINESS_ATTRIBUTES, orderJson, withBusiness } from '../services/orders.js';
import { pushOrderCreated, pushOrderUpdated } from '../services/push.js';
import { emitOrderCreated, emitOrderUpdated } from '../services/realtime.js';
import { ok } from '../services/response.js';
import { formatMoney } from '../services/money.js';
import { isMembershipVisible } from '../../shared/membership.js';
import { isOtherCity } from '../../shared/location.js';

export const orderRoutes = Router();

const limit = rateLimit({ windowMs: 60 * 60 * 1000, max: config.orderRateLimit, message: 'Hiciste muchos pedidos seguidos, probá de nuevo más tarde' });

// Public: place an order. Prices, availability and rules come from the database, never from the client.
orderRoutes.post('/', limit, asyncHandler(async (req, res) => {
  const data = orderCreateSchema.parse(req.body);
  // A signed-in buyer keeps the order in their account.
  const buyer = await optionalUser(req);
  if (buyer?.disabledAt) throw new HttpError(403, 'Tu cuenta fue deshabilitada y no puede hacer pedidos');

  const business = await Business.findByPk(data.businessId);
  if (!business) throw new HttpError(404, 'No encontramos ese negocio');
  if (!business.isActive || !isMembershipVisible(business.membershipPaidUntil)) throw new HttpError(409, 'Este negocio no está disponible por ahora y no recibe pedidos');
  if (buyer && business.ownerId === buyer.id) throw new HttpError(400, 'No podés hacerle un pedido a tu propio negocio');
  // Only the account's zone is known here (a guest's stays in their browser, where the checkout checks it).
  if (buyer?.location && isOtherCity(buyer.location, business)) {
    throw new HttpError(409, `Este negocio está en otra ciudad, fuera de tu zona (${buyer.location.locality}). Cambiá tu zona o quitalo del carrito`);
  }
  if (!business.deliveryOptions.includes(data.fulfillment)) throw new HttpError(400, data.fulfillment === 'delivery' ? 'Este negocio no hace delivery' : 'Este negocio no tiene retiro en el local');
  if (!business.paymentMethods.includes(data.paymentMethod)) throw new HttpError(400, 'Este negocio no acepta ese medio de pago');

  const quantities = new Map<string, number>();
  for (const { productId, quantity } of data.items) quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  const products = await Product.findAll({ where: { id: [...quantities.keys()], businessId: business.id } });
  if (products.length !== quantities.size) throw new HttpError(400, 'Algún producto ya no está en el catálogo de este negocio');

  const items: OrderItem[] = products.map((p) => {
    const quantity = quantities.get(p.id)!;
    if (!p.isAvailable) throw new HttpError(400, `"${p.name}" ya no está disponible`);
    if (p.stock != null && quantity > p.stock) throw new HttpError(400, `De "${p.name}" quedan ${p.stock}`);
    return { productId: p.id, name: p.name, unitPrice: p.price, quantity, subtotal: Math.round(p.price * quantity * 100) / 100, image: p.images[0] ?? null };
  });

  const subtotal = items.reduce((sum, i) => sum + i.subtotal, 0);
  const isDelivery = data.fulfillment === 'delivery';
  if (isDelivery && business.minimumOrder && subtotal < business.minimumOrder) {
    throw new HttpError(400, `El pedido mínimo para delivery es ${formatMoney(business.minimumOrder)}`);
  }
  const deliveryFee = isDelivery ? business.deliveryFee ?? 0 : 0;

  // Idempotency: the same checkout attempt (a retry, a double click) gets the order it already created.
  const previousAttempt = async () => {
    if (!data.clientRequestId) return null;
    const existing = await Order.findOne({ where: { clientRequestId: data.clientRequestId } });
    if (existing && existing.businessId !== business.id) throw new HttpError(409, 'Ese pedido ya se envió a otro negocio');
    return existing;
  };

  const { order, created } = await oneAtATime(async () => {
    const existing = await previousAttempt();
    if (existing) return { order: existing, created: false };
    try {
      const last = (await Order.max('number', { where: { businessId: business.id } })) as number | null;
      const fresh = await Order.create({
        publicCode: newPublicCode(),
        clientRequestId: data.clientRequestId ?? null,
        customerUserId: buyer && buyer.role !== 'admin' ? buyer.id : null,
        number: (last ?? 0) + 1,
        businessId: business.id,
        items,
        subtotal,
        deliveryFee,
        total: subtotal + deliveryFee,
        fulfillment: data.fulfillment,
        deliveryAddress: isDelivery ? data.deliveryAddress : null,
        paymentMethod: data.paymentMethod,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        notes: data.notes,
        status: 'pending',
        statusHistory: [{ status: 'pending', at: new Date().toISOString(), by: 'customer' }],
      });
      return { order: fresh, created: true };
    } catch (err) {
      // Several server processes (Postgres): the loser of the unique index gets the winner's order.
      const winner = err instanceof UniqueConstraintError ? await previousAttempt() : null;
      if (winner) return { order: winner, created: false };
      throw err;
    }
  });

  const saved = orderJson((await withBusiness(order.id))!);
  if (created) {
    emitOrderCreated(saved);
    pushOrderCreated(saved);
  }
  // whatsapp: whether the business wants the order link by WhatsApp too (its setting now, not the cart's copy).
  ok(res, { order: saved, url: `${config.appUrl}/pedido/${order.publicCode}`, whatsapp: business.whatsappCheckout }, created ? 201 : 200);
}));

// Protected: the orders of the session user's business, newest first. Filters: status (comma list), since (ISO date)
// Protected: the orders the session user placed as a customer, newest first (the whole history)
orderRoutes.get('/customer', requireAuth, asyncHandler(async (req, res) => {
  const orders = await Order.findAll({
    where: { customerUserId: currentUser(req).id, customerHiddenAt: null },
    include: [{ model: Business, attributes: ORDER_BUSINESS_ATTRIBUTES }],
    order: [['createdAt', 'DESC']],
    limit: 200,
  });
  ok(res, orders.map(orderJson));
}));

// Protected: remove a finished order from the buyer's history (the business keeps it). Orders in progress stay.
orderRoutes.delete('/customer/:code', requireAuth, asyncHandler(async (req, res) => {
  const order = await Order.findOne({ where: { publicCode: req.params.code, customerUserId: currentUser(req).id } });
  if (!order) throw new HttpError(404, 'No encontramos ese pedido en tu historial');
  if (!FINAL_STATUSES.includes(order.status)) throw new HttpError(409, 'Los pedidos en curso no se pueden borrar del historial');
  await order.update({ customerHiddenAt: new Date() }, { silent: true });
  ok(res, { hidden: 1 });
}));

// Protected: remove every finished order from the buyer's history
orderRoutes.delete('/customer', requireAuth, asyncHandler(async (req, res) => {
  const [hidden] = await Order.update({ customerHiddenAt: new Date() }, { where: { customerUserId: currentUser(req).id, customerHiddenAt: null, status: FINAL_STATUSES }, silent: true });
  ok(res, { hidden });
}));

// Protected: the buyer cancels an order the business did not confirm within 24 hours of its schedule.
orderRoutes.post('/customer/:code/cancel', requireAuth, asyncHandler(async (req, res) => {
  const order = await Order.findOne({ where: { publicCode: req.params.code, customerUserId: currentUser(req).id }, include: [{ model: Business, attributes: ['hours'] }] });
  if (!order) throw new HttpError(404, 'No encontramos ese pedido en tu cuenta');
  if (order.status !== 'pending') throw new HttpError(409, 'Solo se pueden cancelar los pedidos que el negocio todavía no confirmó. Actualizá la página.');
  if (Date.now() < customerCancelFrom(order, order.business?.hours).getTime()) throw new HttpError(409, 'Todavía no podés cancelar este pedido: el negocio tiene tiempo para confirmarlo');

  await order.update({ status: 'cancelled', statusHistory: [...order.statusHistory, { status: 'cancelled', at: new Date().toISOString(), by: req.impersonation ? 'admin' : 'customer', reason: CUSTOMER_CANCEL_REASON }] });
  const saved = orderJson((await withBusiness(order.id))!);
  emitOrderUpdated(saved);
  pushOrderUpdated(saved);
  ok(res, saved);
}));

// Protected: undo the removal of an order from the history
orderRoutes.post('/customer/:code/restore', requireAuth, asyncHandler(async (req, res) => {
  const [restored] = await Order.update({ customerHiddenAt: null }, { where: { publicCode: req.params.code, customerUserId: currentUser(req).id }, silent: true });
  if (!restored) throw new HttpError(404, 'No encontramos ese pedido en tu historial');
  ok(res, { restored });
}));

const claimLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: config.isTest ? 1000 : 20, message: 'Hiciste muchos intentos seguidos, probá de nuevo en unos minutos' });

// Protected: attach to the account the orders this browser placed before signing in. The code is the
// secret of an order (it is its public link), and orders that already belong to someone are left alone.
orderRoutes.post('/claim', claimLimit, requireAuth, asyncHandler(async (req, res) => {
  const { codes } = claimOrdersSchema.parse(req.body);
  const user = currentUser(req);
  if (user.role === 'admin' || req.impersonation) throw new HttpError(403, 'Esta cuenta no guarda pedidos de cliente');
  const [claimed] = codes.length ? await Order.update({ customerUserId: user.id }, { where: { publicCode: codes, customerUserId: null } }) : [0];
  ok(res, { claimed });
}));

orderRoutes.get('/mine', requireAuth, asyncHandler(async (req, res) => {
  const business = await currentBusiness(req);
  const where: WhereOptions = { businessId: business.id };
  const statuses = typeof req.query.status === 'string' ? req.query.status.split(',').filter(Boolean) : [];
  if (statuses.length) Object.assign(where, { status: statuses });
  if (typeof req.query.since === 'string' && !Number.isNaN(Date.parse(req.query.since))) Object.assign(where, { createdAt: { [Op.gte]: new Date(req.query.since) } });

  ok(res, await Order.findAll({ where, order: [['createdAt', 'DESC']], limit: 200 }));
}));

// Public: an order by its code. The business owner (or an admin) also gets canManage.
orderRoutes.get('/public/:code', asyncHandler(async (req, res) => {
  const order = await Order.findOne({ where: { publicCode: req.params.code }, include: [{ model: Business, attributes: [...ORDER_BUSINESS_ATTRIBUTES, 'ownerId', 'hours'] }] });
  if (!order) throw new HttpError(404, 'No encontramos ese pedido');

  const viewer = await optionalUser(req);
  const canManage = !!viewer && (viewer.role === 'admin' || order.business?.ownerId === viewer.id);
  const isBuyer = !!viewer && !!order.customerUserId && order.customerUserId === viewer.id;
  const cancelFrom = isBuyer && order.status === 'pending' ? customerCancelFrom(order, order.business?.hours).toISOString() : null;
  const json = orderJson(order);
  if (json.business) {
    delete (json.business as unknown as Record<string, unknown>).ownerId;
    delete (json.business as unknown as Record<string, unknown>).hours;
  }
  ok(res, { ...json, canManage, customerCancelFrom: cancelFrom });
}));

// Protected: move an order to another status (owner of the business or admin)
orderRoutes.patch('/:code/status', requireAuth, asyncHandler(async (req, res) => {
  const { status, reason } = orderStatusSchema.parse(req.body);
  const user = currentUser(req);
  const order = await Order.findOne({ where: { publicCode: req.params.code }, include: [{ model: Business, attributes: ['ownerId'] }] });
  if (!order) throw new HttpError(404, 'No encontramos ese pedido');
  if (order.business?.ownerId !== user.id && user.role !== 'admin') throw new HttpError(403, 'Ese pedido no es de tu negocio');
  if (!canTransition(order.status, status as OrderStatus)) throw new HttpError(409, 'Ese cambio de estado no es posible ahora. Actualizá la página.');

  const by = req.impersonation || user.role === 'admin' ? 'admin' : 'business';
  await order.update({ status, statusHistory: [...order.statusHistory, { status, at: new Date().toISOString(), by, reason: reason ?? null }] });

  const saved = orderJson((await withBusiness(order.id))!);
  emitOrderUpdated(saved);
  pushOrderUpdated(saved);
  ok(res, saved);
}));
