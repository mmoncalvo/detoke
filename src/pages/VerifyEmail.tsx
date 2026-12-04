import { Loader2, MailCheck, MailX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { User } from '@shared/types';
import { api, ApiError } from '@/api';
import { EmptyState } from '@/components/common/States';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useTitle } from '@/hooks/useTitle';

type Result = { state: 'loading' } | { state: 'ok'; email: string } | { state: 'error'; message: string };

/** Where the link of the verification email lands. Works signed in or not, on any device. */
export default function VerifyEmail() {
  useTitle('Confirmar email');
  const [params] = useSearchParams();
  const { user, setUser } = useAuth();
  const [result, setResult] = useState<Result>({ state: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = params.get('token');
    if (!token) {
      setResult({ state: 'error', message: 'Al link le falta una parte. Abrilo de nuevo desde el email.' });
      return;
    }
    api<{ email: string }>('/auth/verify-email', { method: 'POST', body: { token } })
      .then(({ email }) => setResult({ state: 'ok', email }))
      .catch((err) => setResult({ state: 'error', message: err instanceof ApiError ? err.message : 'No pudimos confirmar tu email, probá de nuevo' }));
  }, [params]);

  // The signed-in account updates at once, so the reminder goes away.
  useEffect(() => {
    if (result.state === 'ok' && user && user.email === result.email && !user.emailVerified) setUser({ ...user, emailVerified: true } satisfies User);
  }, [result, user, setUser]);

  const home = user ? (user.role === 'customer' ? '/' : '/dashboard') : '/login';

  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      {result.state === 'loading' && (
        <div className="flex flex-col items-center gap-3 text-muted-foreground" role="status">
          <Loader2 className="size-7 animate-spin" />
          Confirmando tu email…
        </div>
      )}
      {result.state === 'ok' && (
        <EmptyState
          icon={MailCheck}
          title="¡Listo, email confirmado!"
          description={`Confirmamos ${result.email}. Ya podés seguir usando Detoke.`}
          action={<Button asChild><Link to={home}>{user ? 'Continuar' : 'Ingresar'}</Link></Button>}
        />
      )}
      {result.state === 'error' && (
        <EmptyState
          icon={MailX}
          title="No pudimos confirmar tu email"
          description={user ? `${result.message} Podés pedir otro link desde el aviso de arriba.` : result.message}
          action={<Button asChild variant="outline"><Link to={home}>{user ? 'Volver' : 'Ingresar'}</Link></Button>}
        />
      )}
    </div>
  );
}
