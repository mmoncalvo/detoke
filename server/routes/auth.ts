import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { cartSchema, locationSchema, notificationsSchema, themeSchema, customerRegisterSchema, loginSchema, passwordChangeSchema, profileSchema, registerSchema } from '../../shared/schemas.js';
import { config } from '../config.js';
import { sequelize } from '../db.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { currentUser, requireAuth, requireOwnSession, signToken } from '../middleware/requireAuth.js';
import { Business, BusinessCategory, Product, User } from '../models/index.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { ok } from '../services/response.js';
import { saveImage, upload } from '../services/upload.js';
import { uniqueSlug } from '../services/slug.js';
import { ownerBusinessJson, publicBusinessWhere } from '../services/membership.js';
import { trialPaidUntil } from '../../shared/membership.js';
import { toCustomerLocation } from '../../shared/location.js';
import { z } from 'zod';
import { readVerificationToken, sendVerificationEmail } from '../services/mail.js';

export const authRoutes = Router();

export const DISABLED_ACCOUNT = 'Tu cuenta fue deshabilitada por el equipo de Detoke. Escribinos desde Contacto si querés revisarlo.';

export const userData = (user: User) => ({ id: user.id, email: user.email, emailVerified: !!user.emailVerifiedAt, name: user.name, phone: user.phone, address: user.address ?? null, role: user.role, avatarUrl: user.avatarUrl ?? null, theme: user.theme ?? null, notifications: user.notifications ?? null, location: user.location ?? null });
export const businessOf = async (user: User) => ownerBusinessJson(await Business.findOne({ where: { ownerId: user.id }, include: [BusinessCategory] }));

const registerLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: config.registerRateLimit, message: 'Creaste varias cuentas seguidas, probá de nuevo más tarde' });
const loginMessage = 'Hiciste muchos intentos seguidos, esperá unos minutos y probá de nuevo';
const loginLimitIp = rateLimit({ windowMs: 15 * 60 * 1000, max: config.loginRateLimit.perIp, message: loginMessage, failuresOnly: true });
const loginLimitEmail = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: config.loginRateLimit.perEmail,
  message: loginMessage,
  failuresOnly: true,
  key: (req) => `email:${typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''}`,
});

/** The welcome flow never waits for the email, and a mail failure never fails the request. */
const sendVerificationQuietly = (user: User) => void sendVerificationEmail(user).catch((err) => console.error('[mail] verify email:', err));

authRoutes.post('/register', registerLimit, asyncHandler(async (req, res) => {
  const { business: businessData, password, ...account } = registerSchema.parse(req.body);

  if (await User.findOne({ where: { email: account.email } })) throw new HttpError(409, 'Ya hay una cuenta con ese email');
  if (!(await BusinessCategory.findByPk(businessData.businessCategoryId))) throw new HttpError(400, 'Elegí un rubro de la lista');

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await sequelize.transaction(async (transaction) => {
    const created = await User.create({ ...account, passwordHash }, { transaction });
    const slug = await uniqueSlug(Business, businessData.name, transaction);
    await Business.create({ ...businessData, slug, ownerId: created.id, membershipPaidUntil: trialPaidUntil() }, { transaction });
    return created;
  });
  sendVerificationQuietly(user);

  ok(res, { token: signToken(user), user: userData(user), business: await businessOf(user) }, 201);
}));

// Public: a customer account (no business)
authRoutes.post('/register/customer', registerLimit, asyncHandler(async (req, res) => {
  const { password, ...account } = customerRegisterSchema.parse(req.body);
  if (await User.findOne({ where: { email: account.email } })) throw new HttpError(409, 'Ya hay una cuenta con ese email');
  const user = await User.create({ ...account, role: 'customer', passwordHash: await bcrypt.hash(password, 10) });
  sendVerificationQuietly(user);
  ok(res, { token: signToken(user), user: userData(user), business: null }, 201);
}));

authRoutes.post('/login', loginLimitIp, loginLimitEmail, asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);

  const user = await User.unscoped().findOne({ where: { email } });
  if (user && !user.passwordHash && user.googleId) throw new HttpError(401, 'Esta cuenta usa Google para ingresar');
  if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'El email o la contraseña no son correctos');
  if (user.disabledAt) throw new HttpError(403, DISABLED_ACCOUNT);

  ok(res, { token: signToken(user), user: userData(user), business: await businessOf(user) });
}));

authRoutes.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = currentUser(req);
  const actor = req.impersonation?.admin;
  ok(res, {
    user: userData(user),
    business: await businessOf(user),
    impersonatedBy: actor ? { id: actor.id, name: actor.name, email: actor.email } : null,
  });
}));

/** Whether the session user has a password and a linked Google account (the account page needs it). */
authRoutes.get('/me/security', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.unscoped().findByPk(currentUser(req).id, { attributes: ['passwordHash', 'googleId'] });
  ok(res, { hasPassword: !!user?.passwordHash, hasGoogle: !!user?.googleId });
}));

authRoutes.patch('/me', requireAuth, asyncHandler(async (req, res) => {
  const data = profileSchema.parse(req.body);
  const user = currentUser(req);
  if (data.email !== user.email) {
    // Changing the email changes how the account signs in: only its owner can do it.
    if (req.impersonation) throw new HttpError(403, 'El email lo puede cambiar solo el dueño de la cuenta');
    if (await User.findOne({ where: { email: data.email } })) throw new HttpError(409, 'Ya hay una cuenta con ese email');
  }
  const emailChanged = data.email !== user.email;
  // A new email has to be confirmed again.
  await user.update(emailChanged ? { ...data, emailVerifiedAt: null } : data);
  if (emailChanged) sendVerificationQuietly(user);
  ok(res, userData(user));
}));

const verifyLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: config.verifyEmailRateLimit, message: 'Ya te mandamos varios emails, revisá tu bandeja (y spam) o probá más tarde' });

// Public: confirm the email with the link we sent. Works without a session (the link may open on another device).
const verifyLinkLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 30, message: 'Hiciste muchos intentos seguidos, probá de nuevo más tarde', failuresOnly: true });

authRoutes.post('/verify-email', verifyLinkLimit, asyncHandler(async (req, res) => {
  const { token } = z.object({ token: z.string().min(1).max(2000) }).parse(req.body);
  const claims = readVerificationToken(token);
  const user = claims ? await User.findByPk(claims.id) : null;
  // A link for an older email of the account no longer counts.
  if (!claims || !user || user.email !== claims.email) throw new HttpError(400, 'El link no es válido o venció. Pedí uno nuevo desde tu cuenta.');
  if (!user.emailVerifiedAt) await user.update({ emailVerifiedAt: new Date() });
  ok(res, { email: user.email, emailVerified: true });
}));

// Protected: send the verification link again
authRoutes.post('/me/verify-email', verifyLimit, requireAuth, requireOwnSession, asyncHandler(async (req, res) => {
  const user = currentUser(req);
  if (user.emailVerifiedAt) return ok(res, { sent: false, emailVerified: true });
  const sent = await sendVerificationEmail(user);
  if (!sent) throw new HttpError(503, 'No pudimos mandar el email ahora. Probá de nuevo en un rato.');
  ok(res, { sent: true, emailVerified: false });
}));

const passwordLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: config.passwordRateLimit, message: 'Hiciste muchos intentos seguidos, probá de nuevo en unos minutos' });

authRoutes.post('/me/password', passwordLimit, requireAuth, asyncHandler(async (req, res) => {
  if (req.impersonation) throw new HttpError(403, 'La contraseña la puede cambiar solo el dueño de la cuenta');
  const { currentPassword, newPassword } = passwordChangeSchema.parse(req.body);
  const user = await User.unscoped().findByPk(currentUser(req).id);
  if (!user) throw new HttpError(404, 'No encontramos la cuenta');
  if (user.passwordHash) {
    // 400 and not 401: a wrong password must not end the session.
    if (!currentPassword) throw new HttpError(400, 'Completá tu contraseña actual');
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new HttpError(400, 'La contraseña actual no es correcta');
  }
  await user.update({ passwordHash: await bcrypt.hash(newPassword, 10) });
  ok(res, { hasPassword: true });
}));

authRoutes.post('/me/avatar', requireAuth, upload.single('image'), asyncHandler(async (req, res) => {
  const user = currentUser(req);
  await user.update({ avatarUrl: await saveImage(req.file, 'avatar') });
  ok(res, userData(user));
}));

authRoutes.delete('/me/avatar', requireAuth, asyncHandler(async (req, res) => {
  const user = currentUser(req);
  await user.update({ avatarUrl: null });
  ok(res, userData(user));
}));

// Protected: the color mode chosen in Mi cuenta
authRoutes.put('/me/theme', requireAuth, asyncHandler(async (req, res) => {
  const { theme } = themeSchema.parse(req.body);
  const user = currentUser(req);
  await user.update({ theme });
  ok(res, userData(user));
}));

// Protected: whether the user wants system notifications (Mi cuenta, or the prompt on an order page)
authRoutes.put('/me/notifications', requireAuth, asyncHandler(async (req, res) => {
  const { enabled } = notificationsSchema.parse(req.body);
  const user = currentUser(req);
  if (req.impersonation) throw new HttpError(403, 'Esta preferencia solo la puede cambiar la persona dueña de la cuenta');
  await user.update({ notifications: enabled });
  ok(res, userData(user));
}));

// Protected: the customer's zone (the location prompt, the navbar or Mi cuenta); null clears it
authRoutes.put('/me/location', requireAuth, asyncHandler(async (req, res) => {
  const { location } = locationSchema.parse(req.body);
  const user = currentUser(req);
  if (req.impersonation) throw new HttpError(403, 'Esta preferencia solo la puede cambiar la persona dueña de la cuenta');
  await user.update({ location: location ? toCustomerLocation(location) : null });
  ok(res, userData(user));
}));

// Protected: the saved cart, with each product as it is today (unavailable ones and hidden businesses, disabled or suspended, are left out)
authRoutes.get('/me/cart', requireAuth, asyncHandler(async (req, res) => {
  const lines = currentUser(req).cart ?? [];
  const products = lines.length ? await Product.findAll({
    where: { id: lines.map((l) => l.productId), isAvailable: true },
    include: [{ model: Business, attributes: ['id', 'name', 'slug', 'logo', 'whatsapp', 'hours', 'deliveryOptions', 'paymentMethods', 'deliveryFee', 'minimumOrder'], where: publicBusinessWhere() }],
  }) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  ok(res, lines.flatMap((line) => {
    const product = byId.get(line.productId);
    return product ? [{ product, quantity: line.quantity }] : [];
  }));
}));

// Protected: replace the saved cart (the web app sends it after every change)
authRoutes.put('/me/cart', requireAuth, asyncHandler(async (req, res) => {
  const { items } = cartSchema.parse(req.body);
  const merged = new Map<string, number>();
  for (const item of items) merged.set(item.productId, Math.min(99, (merged.get(item.productId) ?? 0) + item.quantity));
  await currentUser(req).update({ cart: [...merged].map(([productId, quantity]) => ({ productId, quantity })) });
  ok(res, { saved: merged.size });
}));
