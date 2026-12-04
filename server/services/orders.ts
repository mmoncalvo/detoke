import crypto from 'node:crypto';
import { isMembershipVisible } from '../../shared/membership.js';
import type { Order as OrderDTO } from '../../shared/orders.js';
import { Business, Order } from '../models/index.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** 12 URL-safe characters without look-alikes: about 70 bits, not guessable. */
export function newPublicCode() {
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs order creations one after another in this process. SQLite allows a single writer,
 * so simultaneous orders would fail with SQLITE_BUSY; it also lets a repeated request see
 * the order the previous one just created.
 */
export function oneAtATime<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

export const ORDER_BUSINESS_ATTRIBUTES = ['id', 'name', 'slug', 'logo', 'whatsapp', 'address', 'isActive', 'membershipPaidUntil'];

/** The order with its business; isActive there means "visible on the site" (enabled and membership not suspended), and the membership date stays private. */
export function orderJson(order: Order): OrderDTO {
  const json = order.toJSON() as OrderDTO & { business?: { isActive: boolean; membershipPaidUntil?: string | null } };
  if (json.business && 'membershipPaidUntil' in json.business) {
    const { membershipPaidUntil, ...business } = json.business;
    json.business = { ...business, isActive: business.isActive && isMembershipVisible(membershipPaidUntil) };
  }
  return json;
}

export const withBusiness = (id: string) => Order.findByPk(id, { include: [{ model: Business, attributes: ORDER_BUSINESS_ATTRIBUTES }] });
