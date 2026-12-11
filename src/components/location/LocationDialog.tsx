import { ArrowLeft, Loader2, LocateFixed, MapPin } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fold } from '@shared/business';
import { locationLabel, nearestLocality, type CustomerLocation, type LocationInput } from '@shared/location';
import { DEPARTMENTS, LOCALITIES, type Locality } from '@shared/uruguay';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { NO_AUTOFILL } from '@/components/ui/input';

type Step = 'start' | 'locating' | 'confirm' | 'list';

interface Found {
  locality: Locality;
  latitude: number;
  longitude: number;
}

const departmentOf = new Map<string, string>(DEPARTMENTS.map((d) => [d.code, d.name]));

/** Asks the browser for the position. Rejects with a message for the person. */
function currentPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation || !window.isSecureContext) return reject(new Error('Tu navegador no permite usar la ubicación acá. Elegí tu localidad de la lista.'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED
        ? 'No nos diste permiso para usar tu ubicación. Elegí tu localidad de la lista.'
        : 'No pudimos obtener tu ubicación. Elegí tu localidad de la lista.')),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  });
}

/**
 * "¿Dónde estás?": the device's position (confirmed by the person, since computers can be off by a town)
 * or a locality from the list of Uruguay. onClose(true) means the person dismissed it without choosing.
 */
export function LocationDialog({ open, location, onClose, onSave }: {
  open: boolean;
  location: CustomerLocation | null;
  onClose: (dismissed: boolean) => void;
  onSave: (input: LocationInput | null) => Promise<void>;
}) {
  const [step, setStep] = useState<Step>('start');
  const [notice, setNotice] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep('start');
    setNotice('');
    setFound(null);
    setQuery('');
  }, [open]);

  const toList = (message = '') => {
    setNotice(message);
    setStep('list');
  };

  const locate = async () => {
    setStep('locating');
    try {
      const point = await currentPosition();
      const locality = nearestLocality(point);
      if (!locality) return toList('No encontramos una localidad de Uruguay cerca de tu ubicación. Elegila de la lista.');
      setFound({ locality, ...point });
      setStep('confirm');
    } catch (err) {
      toList((err as Error).message);
    }
  };

  const save = (input: LocationInput | null) => {
    onClose(false);
    void onSave(input);
  };

  const groups = useMemo(() => {
    const term = fold(query.trim());
    const matches = (l: Locality) => !term || fold(l.name).includes(term) || fold(departmentOf.get(l.department) ?? '').includes(term);
    return DEPARTMENTS
      .map((d) => ({ ...d, localities: LOCALITIES.filter((l) => l.department === d.code && matches(l)) }))
      .filter((d) => d.localities.length > 0);
  }, [query]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose(true)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-3 sm:justify-start">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><MapPin className="size-5" /></span>
            {step === 'list' ? 'Elegí tu localidad' : '¿Dónde estás?'}
          </DialogTitle>
          <DialogDescription className="mt-2 !leading-6">
            {step === 'confirm' && found
              ? <>Parece que estás en <strong className="font-semibold text-foreground">{locationLabel({ locality: found.locality.name, department: found.locality.department })}</strong>. ¿Es correcto?</>
              : step === 'list'
                ? notice || 'Te mostramos primero los comercios de esa zona.'
                : 'Así te mostramos primero los comercios de tu zona. Solo guardamos tu localidad, no tu dirección, y no se la mostramos a los comercios.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'list' && (
          <Command shouldFilter={false} className="rounded-lg border">
            <CommandInput autoFocus className="text-base md:text-sm" placeholder="Ej: Dolores" value={query} onValueChange={setQuery} name="detoke-locality-query" {...NO_AUTOFILL} />
            <CommandList className="max-h-[min(50vh,320px)]">
              <CommandEmpty>No encontramos esa localidad.</CommandEmpty>
              {groups.map((d) => (
                <CommandGroup key={d.code} heading={d.name}>
                  {d.localities.map((l) => (
                    <CommandItem key={l.id} value={l.id} onSelect={() => save({ localityId: l.id, latitude: null, longitude: null, source: 'list' })}>
                      <MapPin />
                      <span className="flex-1 truncate">{l.name}</span>
                      {location?.localityId === l.id && <span className="text-xs text-muted-foreground">Actual</span>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        )}

        <DialogFooter className="gap-2 sm:items-center">
          {step === 'confirm' && found ? (
            <>
              <Button type="button" variant="secondary" onClick={() => toList()}>No, elegir otra</Button>
              <Button type="button" onClick={() => save({ localityId: found.locality.id, latitude: found.latitude, longitude: found.longitude, source: 'device' })}>Confirmar</Button>
            </>
          ) : step === 'list' ? (
            <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => { setNotice(''); setStep('start'); }}><ArrowLeft /> Volver</Button>
          ) : (
            <>
              {location
                ? <Button type="button" variant="link" className="text-muted-foreground sm:mr-auto" onClick={() => save(null)}>Ver todo Uruguay</Button>
                : <Button type="button" variant="link" className="text-muted-foreground sm:mr-auto" onClick={() => onClose(true)}>Ahora no</Button>}
              <Button type="button" variant="secondary" disabled={step === 'locating'} onClick={() => toList()}>Elegir de la lista</Button>
              <Button type="button" disabled={step === 'locating'} onClick={() => void locate()}>
                {step === 'locating' ? <Loader2 className="animate-spin" /> : <LocateFixed />} Usar mi ubicación
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
