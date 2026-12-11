// The customer's zone in this browser (and in the account when signed in, see LocationContext).
import type { CustomerLocation } from '@shared/location';

export const LOCATION_KEY = 'detoke.location';
/** When the prompt was last closed with "Ahora no", so it waits before asking again. */
const LOCATION_ASKED_KEY = 'detoke.locationAsked';
const ASK_AGAIN_AFTER_DAYS = 30;
/** Fired on this tab when the saved zone changes, so every view updates. */
export const LOCATION_EVENT = 'detoke:location';

export function readLocation(): CustomerLocation | null {
  try {
    const value = JSON.parse(localStorage.getItem(LOCATION_KEY) ?? 'null') as CustomerLocation | null;
    return value && typeof value.localityId === 'string' ? value : null;
  } catch {
    return null;
  }
}

export function writeLocation(location: CustomerLocation | null) {
  try {
    if (location) localStorage.setItem(LOCATION_KEY, JSON.stringify(location));
    else localStorage.removeItem(LOCATION_KEY);
  } catch {
    /* storage not available: the zone lasts for this page only */
  }
  window.dispatchEvent(new Event(LOCATION_EVENT));
}

export function wasAskedRecently(now = Date.now()) {
  try {
    const at = Number(localStorage.getItem(LOCATION_ASKED_KEY));
    return !!at && now - at < ASK_AGAIN_AFTER_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return true;
  }
}

export function markLocationAsked(now = Date.now()) {
  try {
    localStorage.setItem(LOCATION_ASKED_KEY, String(now));
  } catch {
    /* storage not available */
  }
}
