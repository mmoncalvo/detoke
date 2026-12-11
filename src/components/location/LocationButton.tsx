import { MapPin } from 'lucide-react';
import { locationLabel } from '@shared/location';
import { Button } from '@/components/ui/button';
import { useCustomerLocation } from '@/context/LocationContext';
import { cn } from '@/lib/utils';

/** Navbar: the chosen zone (just the pin below xl, so the menu fits in one line); opens the dialog to change it. */
export function LocationButton({ className }: { className?: string }) {
  const { location, openLocationDialog } = useCustomerLocation();
  const label = location ? location.locality : 'Elegí tu zona';
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn('h-8 min-[420px]:h-9 sm:h-10 w-8 min-[420px]:w-9 sm:w-10 gap-1.5 px-0 xl:w-auto xl:max-w-44 xl:px-2', className)}
      aria-label={location ? `Tu zona: ${locationLabel(location)}. Cambiar` : 'Elegí tu zona'}
      title={location ? `Tu zona: ${locationLabel(location)}` : 'Elegí tu zona'}
      onClick={openLocationDialog}
    >
      <MapPin className="size-5" />
      <span className="hidden truncate text-sm font-medium xl:inline">{label}</span>
    </Button>
  );
}
