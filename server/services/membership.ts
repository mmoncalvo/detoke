// Membership on the server: the filter that hides suspended businesses and the owner/admin view of a business.
import { Op, type WhereOptions } from 'sequelize';
import { membership, today, visibleSince } from '../../shared/membership.js';
import type { Business } from '../models/index.js';

/** Fields only the owner and admins see. */
export const MEMBERSHIP_ATTRIBUTES = ['membershipPlan', 'membershipPaidUntil'];

/**
 * Where clause for every public query of businesses: enabled by an admin and with the membership
 * active or overdue (suspended businesses disappear from the site). Computed per request, so no cron is needed.
 */
export const publicBusinessWhere = (on = today()): WhereOptions => ({ isActive: true, membershipPaidUntil: { [Op.gte]: visibleSince(on) } });

/** Internal fields that never leave in public responses: who owns it and why an admin disabled it. */
const INTERNAL_ATTRIBUTES = ['ownerId', 'disabledAt', 'disabledReason'];

/** Public attributes of a business: everything but the membership and the internal fields. */
export const publicBusinessAttributes = { exclude: [...MEMBERSHIP_ATTRIBUTES, ...INTERNAL_ATTRIBUTES] };

/** A business as its owner (or an admin) sees it: with the membership status. */
export function ownerBusinessJson(business: Business | null) {
  if (!business) return null;
  return { ...business.toJSON(), membership: membership(business) };
}
