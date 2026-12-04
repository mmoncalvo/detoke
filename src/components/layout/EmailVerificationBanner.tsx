import { Loader2, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, ApiError } from '@/api';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';

const DISMISSED_KEY = 'detoke.verifyEmailDismissed';

/** Reminds a signed-in user to confirm their email, with a button to get the link again. */
export function EmailVerificationBanner() {
  const { user, impersonatedBy } = useAuth();
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISSED_KEY) === user?.email;
    } catch {
      return false;
    }
  });
  if (!user || user.emailVerified || impersonatedBy || dismissed) return null;

  const resend = async () => {
    setBusy(true);
    try {
      await api('/auth/me/verify-email', { method: 'POST' });
      toast.success(`Te mandamos el link a ${user.email}`, { description: 'Si no lo ves, revisá la carpeta de spam.' });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No pudimos mandar el email, probá de nuevo');
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED_KEY, user.email);
    } catch {
      /* private mode: it only stays hidden on this page */
    }
  };

  return (
    <div role="status" className="border-b bg-secondary/60">
      <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm">
        <MailCheck className="size-4 shrink-0 text-primary" aria-hidden />
        <p className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-auto">
          Confirmá tu email: te mandamos un link a <strong className="break-all">{user.email}</strong>.
        </p>
        <div className="ml-7 flex items-center gap-1 sm:ml-0">
          <Button size="sm" variant="outline" className="h-8" onClick={resend} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Reenviar link
          </Button>
          <Button size="sm" variant="ghost" className="h-8 text-muted-foreground" onClick={dismiss}>Ahora no</Button>
        </div>
      </div>
    </div>
  );
}
