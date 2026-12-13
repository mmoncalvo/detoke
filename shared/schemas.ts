// Validation shared by the API and the forms. Messages are shown to users.
import { z } from 'zod';
import { isPushServiceUrl } from './push.js';
import { CONTACT_REASONS, CONTACT_STATUSES } from './contact.js';
import { isDate, MEMBERSHIP_PAYMENT_METHODS, MEMBERSHIP_PLANS } from './membership.js';
import { ORDER_STATUSES } from './orders.js';
import { DAYS, DELIVERY_OPTIONS, normalizeWhatsapp, PAYMENT_METHODS, type BusinessHours } from './business.js';
import { distanceKm, findLocality, MAX_DEVICE_DISTANCE_KM } from './location.js';

const required = (label: string, max = 120) => z.string({ error: `Completá ${label}` }).trim().min(1, `Completá ${label}`).max(max, `Máximo ${max} caracteres`);

const optionalText = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`).nullish().transform((v) => v || null);

const optionalUrl = z
  .string()
  .trim()
  .max(255)
  .nullish()
  .transform((v) => (v ? (/^https?:\/\//i.test(v) ? v : `https://${v}`) : null))
  .refine((v) => v === null || z.string().url().safeParse(v).success, 'Ingresá una dirección web válida');

const whatsapp = z
  .string({ error: 'Completá el WhatsApp' })
  .transform(normalizeWhatsapp)
  .refine((v) => /^[1-9]\d{9,14}$/.test(v), 'Ingresá un número válido, por ejemplo 099 123 456');

const optionalPhone = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || /^[+\d][\d\s()-]{6,20}$/.test(v), 'Ingresá un teléfono válido');

const requiredPhone = z
  .string({ error: 'Completá tu teléfono' })
  .trim()
  .min(1, 'Completá tu teléfono')
  .refine((v) => /^[+\d][\d\s()-]{6,20}$/.test(v), 'Ingresá un teléfono válido');

const money = (label: string) =>
  z.coerce.number({ error: `Ingresá ${label}` }).min(0, 'No puede ser negativo').max(99_999_999, 'El valor es demasiado alto');

const optionalMoney = z.preprocess((v) => (v === '' || v === undefined ? null : v), money('un número').nullable());

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Horario inválido');

const dayHours = z
  .object({ open: z.boolean(), ranges: z.array(z.object({ from: time, to: time })).max(3, 'Hasta tres franjas por día') })
  .refine((day) => !day.open || day.ranges.length > 0, 'Agregá al menos una franja horaria')
  .refine((day) => day.ranges.every((r) => r.from !== r.to), 'La franja debe tener un inicio y un fin distintos');

export const hoursSchema = z.object(Object.fromEntries(DAYS.map((day) => [day, dayHours]))) as unknown as z.ZodType<BusinessHours>;

/** Password rules, shared by the schema and the live hints next to the field. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;
export const PASSWORD_RULES = [
  { label: `Al menos ${PASSWORD_MIN} caracteres`, error: `Usá al menos ${PASSWORD_MIN} caracteres`, test: (value: string) => value.length >= PASSWORD_MIN },
] as const;

export const accountSchema = z.object({
  name: required('tu nombre'),
  email: z.string({ error: 'Completá el email' }).trim().toLowerCase().email('Ingresá un email válido'),
  password: z.string({ error: 'Elegí una contraseña' }).min(PASSWORD_MIN, PASSWORD_RULES[0].error).max(PASSWORD_MAX, `Máximo ${PASSWORD_MAX} caracteres`),
});

/**
 * "Repeat the password" in the sign-up forms. Only the web uses it: the API takes the password once.
 * The check runs even while other fields still have errors, so the mismatch shows up right away.
 */
const confirmPasswordShape = { confirmPassword: z.string({ error: 'Repetí la contraseña' }).min(1, 'Repetí la contraseña') };
const passwordsMatch = (data: { password: string; confirmPassword: string }) => data.password === data.confirmPassword;
const passwordsMatchError = {
  path: ['confirmPassword'],
  message: 'Las contraseñas no coinciden',
  when: ({ value }: { value: unknown }) => {
    const data = value as { password?: unknown; confirmPassword?: unknown };
    return typeof data.password === 'string' && typeof data.confirmPassword === 'string' && data.confirmPassword !== '';
  },
};

export const newBusinessSchema = z.object({
  name: required('el nombre del negocio', 80),
  businessCategoryId: required('el rubro'),
  whatsapp,
});

export const registerSchema = accountSchema.extend({ business: newBusinessSchema });

/** A customer account: just who you are. */
export const customerRegisterSchema = accountSchema.extend({ phone: optionalPhone });

/** The sign-up forms on the web: the same fields plus the repeated password. */
export const accountFormSchema = accountSchema.extend(confirmPasswordShape).refine(passwordsMatch, passwordsMatchError);
export const customerRegisterFormSchema = customerRegisterSchema.extend(confirmPasswordShape).refine(passwordsMatch, passwordsMatchError);

export const cartSchema = z.object({
  items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(99) })).max(100, 'El carrito tiene demasiados productos'),
});

/** The color mode a user saves in Mi cuenta. */
export const notificationsSchema = z.object({ enabled: z.boolean() });
export const themeSchema = z.object({ theme: z.enum(['light', 'dark'], { message: 'Elegí modo claro u oscuro' }) });

/** The customer's zone (shared/location.ts), or null to see all of Uruguay. A device position must be near the locality. */
export const locationSchema = z.object({
  location: z.object({
    localityId: z.string().refine((id) => !!findLocality(id), 'Elegí una localidad de la lista'),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    source: z.enum(['device', 'list'], { message: 'Ubicación inválida' }),
  })
    .refine((l) => (l.latitude == null) === (l.longitude == null), 'Ubicación inválida')
    .refine((l) => {
      const locality = findLocality(l.localityId);
      return l.latitude == null || !locality || distanceKm(locality, { latitude: l.latitude, longitude: l.longitude! }) <= MAX_DEVICE_DISTANCE_KM;
    }, 'Tu ubicación no coincide con esa localidad')
    .nullable(),
});

/** Order codes saved in this browser, to attach them to the account. */
/** A browser's push subscription (PushSubscription.toJSON()), and optionally an order to follow by code. */
const pushEndpoint = z.string().url().max(1024).refine(isPushServiceUrl, 'Ese servicio de notificaciones no es válido');

export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: pushEndpoint,
    keys: z.object({ p256dh: z.string().min(1).max(255), auth: z.string().min(1).max(255) }),
  }),
  orderCode: z.string().min(6).max(32).optional(),
  /** Sent by the service worker when the browser replaced its subscription. */
  previousEndpoint: pushEndpoint.optional(),
});
export const pushUnsubscribeSchema = z.object({ endpoint: pushEndpoint });

export const claimOrdersSchema = z.object({ codes: z.array(z.string().min(6).max(32)).max(50) });

/** What a user edits in Mi cuenta. */
export const profileSchema = z.object({
  name: required('tu nombre'),
  email: accountSchema.shape.email,
  phone: optionalPhone,
  address: optionalText(160),
});

export const passwordChangeSchema = z
  .object({
    /** Not needed by accounts that only sign in with Google and have no password yet. */
    currentPassword: z.string().optional(),
    newPassword: accountSchema.shape.password,
    confirmPassword: z.string({ error: 'Repetí la contraseña nueva' }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, { path: ['confirmPassword'], message: 'Las contraseñas no coinciden' });

/** An admin disabling or enabling a business. */
export const businessStatusSchema = z.object({
  disabled: z.boolean({ error: 'Indicá si se deshabilita o se habilita' }),
  reason: optionalText(300),
});

export const businessVerifiedSchema = z.object({
  verified: z.boolean({ error: 'Indicá si el negocio está verificado' }),
});

/** An admin registering a membership payment received in cash or by transfer. */
export const membershipPaymentSchema = z.object({
  plan: z.enum(MEMBERSHIP_PLANS, { error: 'Elegí el plan' }),
  method: z.enum(MEMBERSHIP_PAYMENT_METHODS, { error: 'Elegí cómo pagó' }),
  amount: z.coerce.number({ error: 'Ingresá el monto' }).positive('El monto tiene que ser mayor a cero').max(9_999_999, 'El valor es demasiado alto'),
  paidAt: z.string({ error: 'Indicá la fecha del pago' }).refine(isDate, 'Ingresá una fecha válida'),
  note: optionalText(300),
});
export type MembershipPaymentInput = z.input<typeof membershipPaymentSchema>;

export const loginSchema = z.object({
  email: z.string({ error: 'Completá el email' }).trim().toLowerCase().email('Ingresá un email válido'),
  password: z.string({ error: 'Completá la contraseña' }).min(1, 'Completá la contraseña'),
});

export const businessUpdateSchema = z
  .object({
    name: required('el nombre del negocio', 80),
    businessCategoryId: required('el rubro'),
    tagline: optionalText(90),
    description: optionalText(600),
    whatsapp,
    phone: optionalPhone,
    email: z.string().trim().nullish().transform((v) => v || null).refine((v) => v === null || z.string().email().safeParse(v).success, 'Ingresá un email válido'),
    website: optionalUrl,
    instagram: optionalText(60).transform((v) => v?.replace(/^@/, '') ?? null),
    facebook: optionalUrl,
    address: optionalText(160),
    neighborhood: optionalText(80),
    // City, province and department come from the locality (the server fills them in).
    localityId: z.string().trim().nullish().transform((v) => v || null).refine((v) => v === null || !!findLocality(v), 'Elegí una localidad de la lista'),
    postalCode: optionalText(12),
    latitude: z.number().min(-90).max(90).nullish(),
    longitude: z.number().min(-180).max(180).nullish(),
    hours: hoursSchema,
    deliveryOptions: z.array(z.enum(DELIVERY_OPTIONS)).min(1, 'Elegí al menos una forma de entrega'),
    deliveryFee: optionalMoney,
    minimumOrder: optionalMoney,
    deliveryRadiusKm: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().min(0).max(100, 'Máximo 100 km').nullable()),
    paymentMethods: z.array(z.enum(PAYMENT_METHODS)).min(1, 'Elegí al menos un medio de pago'),
    whatsappCheckout: z.boolean(),
  })
  .partial();

export const productSchema = z.object({
  name: required('el nombre del producto', 100),
  description: optionalText(500),
  price: z.coerce.number({ error: 'Ingresá el precio' }).positive('El precio debe ser mayor a cero').max(99_999_999, 'El valor es demasiado alto'),
  compareAtPrice: optionalMoney,
  images: z.array(z.string().max(255)).max(6, 'Hasta seis imágenes').default([]),
  stock: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int('Usá un número entero').min(0, 'No puede ser negativo').nullable()),
  isAvailable: z.boolean().default(true),
  featured: z.boolean().default(false),
  productCategoryId: z.string().trim().nullish().transform((v) => v || null),
});

export const productUpdateSchema = z.object({
  name: productSchema.shape.name,
  description: productSchema.shape.description,
  price: productSchema.shape.price,
  compareAtPrice: productSchema.shape.compareAtPrice,
  images: z.array(z.string().max(255)).max(6, 'Hasta seis imágenes'),
  stock: productSchema.shape.stock,
  isAvailable: z.boolean(),
  featured: z.boolean(),
  productCategoryId: productSchema.shape.productCategoryId,
}).partial();

export const contactSchema = z.object({
  name: required('tu nombre', 80),
  email: z.string({ error: 'Completá el email' }).trim().toLowerCase().email('Ingresá un email válido'),
  phone: optionalPhone,
  reason: z.enum(CONTACT_REASONS, { error: 'Elegí un motivo' }),
  businessName: optionalText(80),
  message: z.string({ error: 'Escribí tu mensaje' }).trim().min(10, 'Contanos un poco más, al menos 10 caracteres').max(2000, 'Máximo 2000 caracteres'),
  consent: z.boolean({ error: 'Necesitamos tu aceptación para responderte' }).refine((v) => v, 'Necesitamos tu aceptación para responderte'),
  /** Honeypot: hidden from people, bots fill it in. */
  company: z.string().max(200).optional(),
});

export const contactStatusSchema = z.object({ status: z.enum(CONTACT_STATUSES, { error: 'Estado inválido' }) });

export const orderCreateSchema = z.object({
  clientRequestId: z.string().uuid().nullish(),
  businessId: required('el negocio'),
  items: z.array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1, 'Cantidad inválida').max(99, 'Máximo 99 por producto') }))
    .min(1, 'El pedido está vacío').max(60, 'Demasiados productos en un pedido'),
  fulfillment: z.enum(DELIVERY_OPTIONS, { error: 'Elegí cómo lo recibís' }),
  paymentMethod: z.enum(PAYMENT_METHODS, { error: 'Elegí cómo pagás' }),
  customerName: required('tu nombre', 80),
  customerPhone: requiredPhone,
  deliveryAddress: optionalText(200),
  notes: optionalText(500),
}).refine((o) => o.fulfillment !== 'delivery' || !!o.deliveryAddress, { message: 'Completá la dirección de entrega', path: ['deliveryAddress'] });

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Estado inválido' }),
  reason: optionalText(200),
});

export type ProfileInput = z.input<typeof profileSchema>;
export type PasswordChangeInput = z.input<typeof passwordChangeSchema>;
export type CustomerRegisterInput = z.input<typeof customerRegisterSchema>;
export type RegisterInput = z.input<typeof registerSchema>;
export type BusinessUpdate = z.output<typeof businessUpdateSchema>;
export type ProductInput = z.input<typeof productSchema>;
