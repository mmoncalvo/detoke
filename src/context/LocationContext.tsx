import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { toCustomerLocation, type CustomerLocation, type LocationInput } from '@shared/location';
import type { User } from '@shared/types';
import { api } from '@/api';
import { LocationDialog } from '@/components/location/LocationDialog';
import { useAuth } from '@/context/AuthContext';
import { LOCATION_EVENT, LOCATION_KEY, markLocationAsked, readLocation, wasAskedRecently, writeLocation } from '@/lib/location';

interface LocationState {
  /** The zone chosen in this browser (the account's, once signed in); null means all of Uruguay. */
  location: CustomerLocation | null;
  /** Saves the zone in this browser, and in the account when signed in. null clears it. */
  setLocation: (input: LocationInput | null) => Promise<void>;
  /** Opens the "¿Dónde estás?" dialog. */
  openLocationDialog: () => void;
}

const LocationContext = createContext<LocationState | null>(null);

export function LocationProvider({ children }: { children: ReactNode }) {
  const { user, impersonatedBy, setUser } = useAuth();
  const [location, setLocationState] = useState<CustomerLocation | null>(readLocation);
  const [open, setOpen] = useState(false);
  // Only the person can change their own account's zone (not an admin acting for them, nor the admin's account).
  const saveInAccount = !!user && !impersonatedBy && user.role !== 'admin';

  // Sign-in, sign-out (AccountSync) and other tabs write the browser's copy: follow it.
  useEffect(() => {
    const sync = () => setLocationState(readLocation());
    const onStorage = (e: StorageEvent) => e.key === LOCATION_KEY && sync();
    window.addEventListener(LOCATION_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(LOCATION_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setLocation = useCallback(async (input: LocationInput | null) => {
    const next = input ? toCustomerLocation(input) : null;
    if (input && !next) return;
    writeLocation(next);
    if (!saveInAccount) return;
    try {
      setUser(await api<User>('/auth/me/location', { method: 'PUT', body: { location: input } }));
    } catch {
      toast.error('No pudimos guardar tu zona en tu cuenta. Quedó guardada en este dispositivo.');
    }
  }, [saveInAccount, setUser]);

  const openLocationDialog = useCallback(() => setOpen(true), []);

  return (
    <LocationContext.Provider value={{ location, setLocation, openLocationDialog }}>
      {children}
      <LocationDialog
        open={open}
        location={location}
        onClose={(dismissed) => {
          if (dismissed && !location) markLocationAsked();
          setOpen(false);
        }}
        onSave={setLocation}
      />
    </LocationContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCustomerLocation() {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useCustomerLocation must be used within LocationProvider');
  return context;
}

const PROMPT_DELAY_MS = 4000;

/**
 * On the pages that list businesses: the first time, a few seconds in, asks where the person is.
 * Not again for a while after "Ahora no", never for admins, and never over another open dialog.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useLocationPrompt() {
  const { user, isLoading } = useAuth();
  const { location, openLocationDialog } = useCustomerLocation();
  const skip = isLoading || !!location || !!user?.location || user?.role === 'admin';

  useEffect(() => {
    if (skip || wasAskedRecently()) return;
    const timer = setTimeout(() => {
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      openLocationDialog();
    }, PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [skip, openLocationDialog]);
}
