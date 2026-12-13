// Types shared by the server and the web app.
import type { BusinessHours, DeliveryOption, PaymentMethod } from './business.js';
import type { CustomerLocation } from './location.js';
import type { DepartmentCode } from './uruguay.js';
import type { Membership, MembershipPaymentMethod, MembershipPlan } from './membership.js';

/** { success: true, data } or { success: false, error }; the error is shown to users, in Spanish. */
export type ApiResponse<T> = { success: true; data: T } | { success: false; error: string; details?: unknown };

export interface BusinessCategory {
  id: string;
  name: string;
  slug: string;
  /** Icon key, see src/lib/category-icons.ts. */
  icon: string;
  businessCount?: number;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  position?: number;
}

export interface Business {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  businessCategoryId: string;
  category?: BusinessCategory;
  tagline: string | null;
  description: string | null;
  logo: string | null;
  coverImage: string | null;
  gallery: string[];
  whatsapp: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string | null;
  province: string | null;
  /** Locality of the shared list (shared/uruguay.ts); city and province are its names. */
  localityId: string | null;
  department: DepartmentCode | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  hours: BusinessHours;
  deliveryOptions: DeliveryOption[];
  deliveryFee: number | null;
  minimumOrder: number | null;
  deliveryRadiusKm: number | null;
  paymentMethods: PaymentMethod[];
  /** The checkout opens WhatsApp with the order link for the business. */
  whatsappCheckout: boolean;
  isVerified: boolean;
  isActive: boolean;
  /** Set when an admin disabled the business (then isActive is false). */
  disabledAt?: string | null;
  disabledReason?: string | null;
  /** Only for the owner and admins; public responses leave it out. */
  membership?: Membership;
  productCount?: number;
  products?: Product[];
}

export type BusinessSummary = Pick<Business, 'id' | 'name' | 'slug' | 'logo' | 'whatsapp' | 'hours' | 'deliveryOptions' | 'deliveryFee' | 'minimumOrder' | 'paymentMethods'>
  /** Older saved carts may not have it; the server's answer to the order decides. */
  & Partial<Pick<Business, 'whatsappCheckout'>>
  /** Where it is, to sort by nearness (older saved carts may not have it). */
  & Partial<Pick<Business, 'city' | 'province' | 'localityId' | 'department' | 'latitude' | 'longitude'>>;

export interface Product {
  id: string;
  businessId: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  compareAtPrice: number | null;
  images: string[];
  /** null means stock is not tracked. */
  stock: number | null;
  isAvailable: boolean;
  featured: boolean;
  productCategoryId: string | null;
  category?: ProductCategory | null;
  business?: BusinessSummary;
}

/** Sellers have a business; customers only buy; admins manage the platform. */
export type UserRole = 'seller' | 'customer' | 'admin';

/** A cart line as the server keeps it. */
export interface CartLine {
  productId: string;
  quantity: number;
}

/** Light or dark color mode. */
export type Theme = 'light' | 'dark';

export interface User {
  id: string;
  email: string;
  /** Whether the owner confirmed the email with the link we sent (or signed in with Google). */
  emailVerified: boolean;
  name: string;
  phone: string | null;
  role: UserRole;
  address?: string | null;
  avatarUrl?: string | null;
  /** Color mode chosen in Mi cuenta; null until the user picks one there. */
  theme?: Theme | null;
  /** Wants system notifications about orders; null until the user chooses. */
  notifications?: boolean | null;
  /** The zone chosen in the location prompt or in Mi cuenta; null until the user picks one. */
  location?: CustomerLocation | null;
}

export type Impersonator = Pick<User, 'id' | 'name' | 'email'>;

export interface Session {
  token: string;
  user: User;
  business: Business | null;
  /** Set while an admin is acting on behalf of this user. */
  impersonatedBy?: Impersonator | null;
}

/** A row of the admin accounts list. */
export interface AdminAccount {
  user: User & { createdAt: string; disabledAt: string | null; disabledReason: string | null };
  business: (Pick<Business, 'id' | 'name' | 'slug' | 'logo' | 'isActive' | 'isVerified' | 'disabledAt' | 'disabledReason' | 'localityId'> & { category: BusinessCategory | null; membership: Membership }) | null;
  productCount: number;
  profile: { done: number; total: number; complete: boolean };
}

export interface MembershipPayment {
  id: string;
  businessId: string;
  plan: MembershipPlan;
  amount: number;
  method: MembershipPaymentMethod;
  paidAt: string;
  periodFrom: string;
  periodUntil: string;
  previousPlan: MembershipPlan | null;
  previousPaidUntil: string | null;
  note: string | null;
  registeredById: string;
  registeredByName: string;
  createdAt: string;
}

/** What the owner sees of each payment. */
export type OwnMembershipPayment = Pick<MembershipPayment, 'id' | 'plan' | 'amount' | 'method' | 'paidAt' | 'periodFrom' | 'periodUntil' | 'createdAt'>;

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export type SearchResult =
  | { type: 'business'; id: string; title: string; subtitle: string; slug: string; image: string | null }
  | { type: 'product'; id: string; title: string; subtitle: string; slug: string; image: string | null; price: number }
  | { type: 'category'; id: string; title: string; subtitle: string; slug: string; icon: string };
