import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

/** Discreet way out of the full-screen auth pages (login/register) back to the storefront. */
export function BackToHome({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cn(
        'group inline-flex cursor-pointer items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
      Volver al inicio
    </Link>
  );
}
