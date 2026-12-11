import { Check, ChevronsUpDown, Loader2, MapPinned, TriangleAlert, Undo2 } from 'lucide-react';
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fold } from '@shared/business';
import type { AddressOption } from '@shared/geo';
import { distanceKm, FAR_LOCALITY_KM, findLocality, localityForPoint, MAX_DEVICE_DISTANCE_KM } from '@shared/location';
import { DEPARTMENTS, LOCALITIES, type DepartmentCode } from '@shared/uruguay';
import { api } from '@/api';
import { Autocomplete } from '@/components/common/Autocomplete';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Input, NO_AUTOFILL } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { MapView, Point } from './LocationPicker';

const LocationPicker = lazy(() => import('./LocationPicker'));

export interface LocationValue {
  department: DepartmentCode | '';
  localityId: string;
  address: string;
  neighborhood: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
}

type FilledField = 'department' | 'localityId' | 'address' | 'neighborhood' | 'postalCode';
const FILLED_FIELDS: FilledField[] = ['department', 'localityId', 'address', 'neighborhood', 'postalCode'];

/** Picking another locality keeps the pin only if it is this close to it; farther, it belonged somewhere else. */
const KEEP_PIN_KM = 15;
/** A pin farther than this from the chosen locality gets a warning (the server refuses beyond MAX_DEVICE_DISTANCE_KM). */
const WARN_PIN_KM = 20;

/** The editable form of a business location, from its stored fields. */
export const toLocationValue = (b: {
  department?: DepartmentCode | null; localityId?: string | null; address?: string | null; neighborhood?: string | null;
  postalCode?: string | null; latitude?: number | null; longitude?: number | null;
}): LocationValue => ({
  department: b.department ?? (b.localityId ? findLocality(b.localityId)?.department ?? '' : ''),
  localityId: b.localityId ?? '',
  address: b.address ?? '',
  neighborhood: b.neighborhood ?? '',
  postalCode: b.postalCode ?? '',
  latitude: b.latitude ?? null,
  longitude: b.longitude ?? null,
});

/** What the API stores (department, city and province come from the locality on the server). */
export const toLocationPayload = ({ department: _department, localityId, ...rest }: LocationValue) => ({ ...rest, localityId: localityId || null });

type Notice = { kind: 'filled' } | { kind: 'far'; name: string; km: number } | { kind: 'outside' } | { kind: 'noAddress' } | null;

/**
 * Department and locality from the same list the buyers use, then address, barrio and the map, kept in sync:
 * moving the pin picks the closest locality of the list and fills in the address (with a way to undo it).
 */
export function LocationFields({ value, onChange }: { value: LocationValue; onChange: (value: LocationValue) => void }) {
  const [view, setView] = useState<MapView>();
  const [lookingUp, setLookingUp] = useState(false);
  const [filled, setFilled] = useState<{ fields: FilledField[]; previous: LocationValue } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [localityOpen, setLocalityOpen] = useState(false);
  const [localityQuery, setLocalityQuery] = useState('');
  const lookup = useRef(0);
  const current = useRef(value);
  current.current = value;

  const locality = value.localityId ? findLocality(value.localityId) : undefined;
  const fly = (zoom: number) => setView({ zoom, key: Date.now() });

  const set = (field: 'address' | 'neighborhood' | 'postalCode', text: string) => {
    setFilled(null);
    onChange({ ...value, [field]: text });
  };

  const pickDepartment = (department: DepartmentCode) => {
    setFilled(null);
    setNotice(null);
    if (department === value.department) return;
    // The locality belongs to one department: changing it asks for the locality again.
    onChange({ ...value, department, localityId: '' });
    // After the department list has closed and given the focus back, so the locality list stays open.
    setTimeout(() => setLocalityOpen(true), 120);
  };

  const pickLocality = (id: string) => {
    const picked = findLocality(id);
    setLocalityOpen(false);
    setLocalityQuery('');
    if (!picked) return;
    setFilled(null);
    setNotice(null);
    const hasPin = value.latitude != null && value.longitude != null;
    const keepPin = hasPin && distanceKm(picked, { latitude: value.latitude!, longitude: value.longitude! }) <= KEEP_PIN_KM;
    // Another place: the old pin, street, barrio and postal code no longer apply.
    onChange(keepPin
      ? { ...value, department: picked.department, localityId: picked.id }
      : { ...value, department: picked.department, localityId: picked.id, address: '', neighborhood: '', postalCode: '', latitude: picked.latitude, longitude: picked.longitude });
    if (!keepPin) fly(13);
  };

  /** A point chosen on the map or from an address: the list's closest locality, plus what the map service found there. */
  const applyPoint = (base: LocationValue, point: { latitude: number; longitude: number }, found: AddressOption | null) => {
    const match = localityForPoint(point, found?.province);
    const next: LocationValue = { ...base, ...point };
    if (match) {
      next.department = match.locality.department;
      next.localityId = match.locality.id;
    }
    if (found) {
      const keepRest = next.localityId === base.localityId;
      next.address = found.address;
      next.neighborhood = found.neighborhood ?? (keepRest ? base.neighborhood : '');
      next.postalCode = found.postalCode ?? (keepRest ? base.postalCode : '');
    }
    const changed = FILLED_FIELDS.filter((field) => next[field] !== base[field]);
    onChange(next);
    setFilled(changed.length ? { fields: changed, previous: base } : null);
    setNotice(!match
      ? { kind: 'outside' }
      : match.km > FAR_LOCALITY_KM
        ? { kind: 'far', name: match.locality.name, km: Math.round(match.km) }
        : !found ? { kind: 'noAddress' } : changed.length ? { kind: 'filled' } : null);
  };

  const searchAddresses = useCallback((q: string) => {
    const { latitude, longitude, localityId } = current.current;
    const center = latitude != null && longitude != null ? { latitude, longitude } : localityId ? findLocality(localityId) : null;
    const near = center ? `&lat=${center.latitude}&lng=${center.longitude}` : '';
    return api<AddressOption[]>(`/geo/addresses?q=${encodeURIComponent(q)}${near}`);
  }, []);

  const pickAddress = (option: AddressOption) => {
    applyPoint(current.current, { latitude: option.latitude, longitude: option.longitude }, option);
    fly(17);
  };

  /** The pin moved on the map: keep the point and fill in what is there. */
  const movePin = async (point: Point) => {
    const before = current.current;
    setFilled(null);
    setNotice(null);
    if (point.latitude == null || point.longitude == null) return onChange({ ...before, ...point });
    const at = { latitude: point.latitude, longitude: point.longitude };
    onChange({ ...before, ...at });

    const ticket = ++lookup.current;
    setLookingUp(true);
    let found: AddressOption | null = null;
    try {
      found = await api<AddressOption | null>(`/geo/reverse?lat=${at.latitude}&lng=${at.longitude}`);
    } catch {
      found = null;
    }
    if (ticket !== lookup.current) return;
    setLookingUp(false);
    applyPoint(before, at, found);
  };

  const undo = () => {
    if (!filled) return;
    onChange({ ...filled.previous, latitude: current.current.latitude, longitude: current.current.longitude });
    setFilled(null);
    setNotice(null);
  };

  const highlight = (field: FilledField) => cn('transition-shadow', filled?.fields.includes(field) && 'ring-2 ring-mustard/70');

  const localities = useMemo(() => {
    const term = fold(localityQuery.trim());
    return LOCALITIES.filter((l) => l.department === value.department && (!term || fold(l.name).includes(term)));
  }, [value.department, localityQuery]);

  // The pin far from the chosen locality: probably one of the two is wrong.
  const pinKm = locality && value.latitude != null && value.longitude != null ? distanceKm(locality, { latitude: value.latitude, longitude: value.longitude }) : 0;
  const departmentName = DEPARTMENTS.find((d) => d.code === value.department)?.name ?? '';
  const missingHref = `/contact?reason=locality&message=${encodeURIComponent(`Mi localidad no está en la lista. Departamento: ${departmentName || '…'}. Localidad: `)}`;
  const undoButton = filled && <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={undo}><Undo2 className="size-3.5" /> Deshacer</Button>;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="location-department">Departamento</Label>
          <Select value={value.department} onValueChange={(v) => pickDepartment(v as DepartmentCode)}>
            <SelectTrigger id="location-department" className={cn('w-full cursor-pointer', highlight('department'))}><SelectValue placeholder="Elegí el departamento" /></SelectTrigger>
            <SelectContent>
              {DEPARTMENTS.map((d) => <SelectItem key={d.code} value={d.code} className="cursor-pointer">{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="location-locality">Localidad</Label>
          <Popover open={localityOpen} onOpenChange={(open) => { setLocalityOpen(open); if (!open) setLocalityQuery(''); }}>
            <PopoverTrigger asChild>
              <Button
                id="location-locality"
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={localityOpen}
                disabled={!value.department}
                className={cn('w-full cursor-pointer justify-between bg-transparent font-normal hover:bg-transparent', !locality && 'text-muted-foreground', highlight('localityId'))}
              >
                <span className="truncate">{locality?.name ?? (value.department ? 'Elegí la localidad' : 'Primero elegí el departamento')}</span>
                <ChevronsUpDown className="opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
              <Command shouldFilter={false}>
                <CommandInput placeholder="Buscá tu localidad" value={localityQuery} onValueChange={setLocalityQuery} name="detoke-business-locality" {...NO_AUTOFILL} />
                <CommandList>
                  <CommandEmpty>No está en la lista.</CommandEmpty>
                  {localities.length > 0 && (
                    <CommandGroup heading={departmentName}>
                      {localities.map((l) => (
                        <CommandItem key={l.id} value={l.id} onSelect={() => pickLocality(l.id)}>
                          <Check className={cn('size-4', l.id === value.localityId ? 'opacity-100' : 'opacity-0')} /> {l.name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                </CommandList>
                <div className="border-t px-3 py-2 text-xs text-muted-foreground">
                  ¿No está tu localidad? <Link to={missingHref} className="cursor-pointer font-medium text-primary hover:underline">Avisanos</Link> y mientras tanto elegí la más cercana.
                </div>
              </Command>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="location-spot">Dirección</Label>
        <Autocomplete<AddressOption>
          id="location-spot"
          value={value.address}
          onInputChange={(text) => set('address', text)}
          search={searchAddresses}
          onSelect={pickAddress}
          getKey={(a) => a.id}
          renderOption={(a) => (
            <>
              <span className="font-medium">{a.address}</span>
              {(a.neighborhood || a.city) && <span className="text-muted-foreground">, {[a.neighborhood, a.city].filter(Boolean).join(', ')}</span>}
            </>
          )}
          minChars={3}
          placeholder={locality ? `Calle y número en ${locality.name}` : 'Calle y número'}
          emptyText="No encontramos esa dirección. Escribila y marcá el punto en el mapa."
          className={highlight('address')}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="location-barrio">Barrio o zona</Label>
          <Input noAutofill id="location-barrio" value={value.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} className={highlight('neighborhood')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="location-cp">Código postal</Label>
          <Input noAutofill id="location-cp" value={value.postalCode} onChange={(e) => set('postalCode', e.target.value)} className={highlight('postalCode')} />
        </div>
      </div>

      <div aria-live="polite" className="min-h-6 space-y-1 text-sm text-muted-foreground">
        {lookingUp && <p className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> Buscando dirección…</p>}
        {!lookingUp && notice?.kind === 'filled' && (
          <p className="flex flex-wrap items-center gap-x-2"><MapPinned className="size-4 text-primary" /> Completamos los datos según el punto del mapa. {undoButton}</p>
        )}
        {!lookingUp && notice?.kind === 'far' && (
          <p className="flex flex-wrap items-center gap-x-1.5">
            <MapPinned className="size-4 text-primary" /> La localidad más cercana de la lista es {notice.name}, a {notice.km} km. Si la tuya no está,
            <Link to={missingHref} className="cursor-pointer font-medium text-primary hover:underline">avisanos</Link>. {undoButton}
          </p>
        )}
        {!lookingUp && notice?.kind === 'outside' && <p>Ese punto está fuera de las localidades de Uruguay. Revisá el mapa o elegí la localidad de la lista.</p>}
        {!lookingUp && notice?.kind === 'noAddress' && <p>No encontramos una dirección en ese punto: completala a mano. {undoButton}</p>}
        {!lookingUp && pinKm > WARN_PIN_KM && (
          <p className={cn('flex items-center gap-2', pinKm > MAX_DEVICE_DISTANCE_KM && 'text-destructive')}>
            <TriangleAlert className="size-4 shrink-0" /> El punto del mapa está a {Math.round(pinKm)} km de {locality?.name}. Revisá el mapa o la localidad.
          </p>
        )}
      </div>

      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <LocationPicker value={value} view={view} onChange={movePin} />
      </Suspense>
    </div>
  );
}
