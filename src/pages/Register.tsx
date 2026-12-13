import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Loader2, ShoppingBag, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { defaultHours, type BusinessHours } from '@shared/business';
import { accountFormSchema, accountSchema, customerRegisterFormSchema, hoursSchema, newBusinessSchema } from '@shared/schemas';
import type { Business, BusinessCategory, Session } from '@shared/types';
import { api, ApiError } from '@/api';
import { GoogleSignIn } from '@/components/auth/GoogleButton';
import { BackToHome } from '@/components/common/BackToHome';
import { BrandMark } from '@/components/common/BrandMark';
import { SelectField, TextField } from '@/components/common/FormFields';
import { NewPasswordFields } from '@/components/common/PasswordFields';
import { HoursEditor } from '@/components/dashboard/HoursEditor';
import { LocationFields, toLocationPayload, toLocationValue, type LocationValue } from '@/components/dashboard/LocationFields';
import { ImageUpload } from '@/components/dashboard/ImageUpload';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/context/AuthContext';
import { useBusinessSaver } from '@/hooks/useBusinessSaver';
import { useFetch } from '@/hooks/useFetch';
import { useTitle } from '@/hooks/useTitle';
import { toast } from 'sonner';
import { Awning } from '@/components/common/Awning';


const STEPS = [
  { title: 'Tu cuenta', subtitle: 'Con estos datos vas a entrar a tu panel.' },
  { title: 'Tu negocio', subtitle: 'Lo básico para que te encuentren.' },
  { title: 'Ubicación', subtitle: 'Contale al barrio dónde estás.' },
  { title: 'Horarios', subtitle: 'Así los clientes saben si estás abierto.' },
  { title: 'Logo y portada', subtitle: 'Una buena imagen hace la diferencia.' },
];

type Account = z.output<typeof accountSchema>;

function StepActions({ onSkip, busy, submitLabel = 'Continuar' }: { onSkip?: () => void; busy?: boolean; submitLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      {onSkip ? <Button type="button" variant="ghost" onClick={onSkip}>Lo completo después</Button> : <span />}
      <Button type="submit" size="lg" disabled={busy}>{busy && <Loader2 className="animate-spin" />} {submitLabel}</Button>
    </div>
  );
}

function AccountStep({ initial, emailError, onNext }: { initial?: Account; emailError?: string; onNext: (account: Account) => void }) {
  const form = useForm<z.input<typeof accountFormSchema>, unknown, z.output<typeof accountFormSchema>>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: initial ? { ...initial, confirmPassword: initial.password } : { name: '', email: '', password: '', confirmPassword: '' },
  });

  useEffect(() => {
    if (emailError) form.setError('email', { message: emailError });
  }, [emailError, form]);

  return (
    <Form {...form}>
      <GoogleSignIn label="Registrarme con Google" as="seller" />
      <form onSubmit={form.handleSubmit(({ confirmPassword: _, ...account }) => onNext(account))} className="mt-4 space-y-4" noValidate>
        <TextField control={form.control} name="name" label="Tu nombre" autoComplete="name" autoFocus />
        <TextField control={form.control} name="email" label="Email" type="email" autoComplete="email" />
        <NewPasswordFields />
        <StepActions />
      </form>
    </Form>
  );
}

function BusinessStep({ onBack, onNext }: { onBack?: () => void; onNext: (business: z.output<typeof newBusinessSchema>) => Promise<void> }) {
  const categories = useFetch<BusinessCategory[]>('/business-categories');
  const form = useForm<z.input<typeof newBusinessSchema>, unknown, z.output<typeof newBusinessSchema>>({ resolver: zodResolver(newBusinessSchema), defaultValues: { name: '', businessCategoryId: '', whatsapp: '' } });

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onNext)} className="space-y-4" noValidate>
        <TextField control={form.control} name="name" label="Nombre del negocio" autoFocus />
        <SelectField control={form.control} name="businessCategoryId" label="Rubro" placeholder="Elegí tu rubro" options={categories.data ?? []} />
        <TextField control={form.control} name="whatsapp" label="WhatsApp del negocio" type="tel" inputMode="tel" placeholder="Ej: 099 123 456" description="Acá te van a llegar los pedidos. Si estás fuera de Uruguay, incluí el código de país." />
        <div className="flex items-center justify-between gap-3 pt-2">
          {onBack ? <Button type="button" variant="ghost" onClick={onBack}>Volver</Button> : <span />}
          <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Loader2 className="animate-spin" />} Crear mi negocio</Button>
        </div>
      </form>
    </Form>
  );
}

function LocationStep({ onNext }: { onNext: () => void }) {
  const { save } = useBusinessSaver();
  const [location, setLocation] = useState<LocationValue>(() => toLocationValue({}));
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (await save(toLocationPayload(location), '')) onNext();
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <LocationFields value={location} onChange={setLocation} />
      <StepActions onSkip={onNext} busy={busy} />
    </form>
  );
}

function HoursStep({ onNext }: { onNext: () => void }) {
  const { save } = useBusinessSaver();
  const [hours, setHours] = useState<BusinessHours>(defaultHours);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = hoursSchema.safeParse(hours);
    if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? 'Revisá los horarios');
    setBusy(true);
    if (await save({ hours }, '')) onNext();
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <HoursEditor value={hours} onChange={setHours} />
      <StepActions onSkip={onNext} busy={busy} />
    </form>
  );
}

function ImagesStep({ onFinish }: { onFinish: () => void }) {
  const { business } = useAuth();
  const { uploadImage } = useBusinessSaver();
  return (
    <form onSubmit={(e) => { e.preventDefault(); onFinish(); }} className="space-y-5">
      <ImageUpload label="Logo" hint="Cuadrado, se ve mejor con fondo liso." value={business?.logo} className="size-32" onUpload={(file) => uploadImage('logo', file)} />
      <ImageUpload label="Foto de portada" hint="Horizontal: tu local, tus productos o tu equipo." value={business?.coverImage} className="aspect-[16/9] w-full" onUpload={(file) => uploadImage('cover', file)} />
      <StepActions submitLabel="Ir a mi panel" />
    </form>
  );
}

function BusinessRegister() {
  useTitle('Sumá tu negocio');
  const navigate = useNavigate();
  const { user, business, isLoading, signIn, setBusiness, setUser } = useAuth();
  const [params] = useSearchParams();
  const [step, setStep] = useState(() => ({ business: 1, location: 2 })[params.get('step') ?? ''] ?? 0);
  const [account, setAccount] = useState<Account>();
  const [emailError, setEmailError] = useState<string>();

  // Signed in without a business (new Google account): start at the business step.
  // Signed in with one: nothing to do here, unless this form is completing it.
  useEffect(() => {
    if (isLoading || !user) return;
    if (!business && user.role !== 'admin') setStep((current) => (current < 1 ? 1 : current));
    else if (step < 2) navigate('/dashboard', { replace: true });
  }, [isLoading, user, business, step, navigate]);

  const createBusiness = async (data: z.output<typeof newBusinessSchema>) => {
    try {
      if (user) {
        // Account made with Google: only the business is missing.
        setBusiness(await api<Business>('/businesses/me', { method: 'POST', body: data }));
        // A buyer who adds a business is a seller from now on.
        if (user.role === 'customer') setUser({ ...user, role: 'seller' });
        setStep(2);
        return;
      }
      const business = data;
      const session = await api<Session>('/auth/register', { method: 'POST', body: { ...account, business } });
      setStep(2);
      signIn(session);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setEmailError(err.message);
        setStep(0);
      } else {
        toast.error((err as Error).message);
      }
    }
  };

  const finish = () => {
    toast.success('¡Listo! Tu negocio ya está publicado');
    navigate('/dashboard');
  };

  return (
    <div className="flex min-h-svh flex-col">
      <Awning />
      <div className="px-4 pt-4 sm:px-6">
        <BackToHome />
      </div>
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-8 pt-4">
        <div className="flex items-center justify-between">
          <BrandMark />
          <span className="text-sm text-muted-foreground">Paso {step + 1} de {STEPS.length}</span>
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} className="mt-4" aria-label="Progreso del registro" />

        <ol className="mt-3 hidden justify-between sm:flex" aria-hidden>
          {STEPS.map((s, i) => (
            <li key={s.title} className={`flex items-center gap-1 text-xs font-medium ${i <= step ? 'text-primary' : 'text-muted-foreground'}`}>
              {i < step && <Check className="size-3" />} {s.title}
            </li>
          ))}
        </ol>

        {user && step === 1 && <p className="mt-8 text-sm text-muted-foreground">Hola, {user.name.split(' ')[0]}. Ya tenés tu cuenta: ahora sumá tu negocio. Vas a seguir pudiendo comprar como hasta ahora.</p>}
        <h1 className={user && step === 1 ? 'mt-2 text-3xl font-bold' : 'mt-8 text-3xl font-bold'}>{STEPS[step].title}</h1>
        <p className="mb-6 mt-1 text-muted-foreground">{STEPS[step].subtitle}</p>

        {step === 0 && <AccountStep initial={account} emailError={emailError} onNext={(a) => { setAccount(a); setEmailError(undefined); setStep(1); }} />}
        {step === 1 && <BusinessStep onBack={user ? undefined : () => setStep(0)} onNext={createBusiness} />}
        {step === 2 && <LocationStep onNext={() => setStep(3)} />}
        {step === 3 && <HoursStep onNext={() => setStep(4)} />}
        {step === 4 && <ImagesStep onFinish={finish} />}

        {step < 2 && <p className="mt-6 text-center text-sm text-muted-foreground">¿Ya tenés cuenta? <Link to="/login" className="font-semibold text-primary hover:underline">Ingresá</Link></p>}
      </div>
    </div>
  );
}

type CustomerInput = z.input<typeof customerRegisterFormSchema>;
type CustomerOutput = z.output<typeof customerRegisterFormSchema>;

/** A buyer's account: name, email and password (or Google), and the phone if they want. */
function CustomerRegister() {
  useTitle('Crear cuenta');
  const navigate = useNavigate();
  const { user, isLoading, signIn } = useAuth();
  const form = useForm<CustomerInput, unknown, CustomerOutput>({
    resolver: zodResolver(customerRegisterFormSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', phone: '' },
  });

  useEffect(() => {
    if (!isLoading && user) navigate('/', { replace: true });
  }, [isLoading, user, navigate]);

  const onSubmit = form.handleSubmit(async ({ confirmPassword: _, ...values }) => {
    try {
      signIn(await api<Session>('/auth/register/customer', { method: 'POST', body: values }));
      toast.success('¡Listo! Tus pedidos y tu carrito ya quedan guardados en tu cuenta');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) form.setError('email', { message: err.message });
      else toast.error((err as Error).message);
    }
  });

  return (
    <AuthShell title="Creá tu cuenta" subtitle="Guardá tus pedidos, tu carrito y tus datos de entrega, en cualquier dispositivo.">
      <Form {...form}>
        <GoogleSignIn label="Registrarme con Google" />
        <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          <TextField control={form.control} name="name" label="Tu nombre" autoComplete="name" autoFocus />
          <TextField control={form.control} name="email" label="Email" type="email" autoComplete="email" />
          <NewPasswordFields />
          <TextField control={form.control} name="phone" label="Teléfono (opcional)" type="tel" autoComplete="tel" description="Para que los comercios te puedan avisar." />
          <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting && <Loader2 className="animate-spin" />} Crear cuenta</Button>
        </form>
      </Form>
      <p className="mt-6 text-center text-sm text-muted-foreground">¿Ya tenés cuenta? <Link to="/login" className="font-semibold text-primary hover:underline">Ingresá</Link></p>
    </AuthShell>
  );
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <Awning />
      <div className="px-4 pt-4 sm:px-6">
        <BackToHome />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-10 pt-4">
        <div className="w-full max-w-md">
          <BrandMark />
          <h1 className="mt-6 text-3xl font-bold">{title}</h1>
          <p className="mb-6 mt-1 text-muted-foreground">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}

/** First question: buying, or selling too. */
function ChooseAccount() {
  useTitle('Crear cuenta');
  const options = [
    { to: '/register?type=customer', icon: ShoppingBag, title: 'Quiero comprar', text: 'Guardá tus pedidos, tu carrito y tus datos de entrega.' },
    { to: '/register?type=business', icon: Store, title: 'Tengo un comercio', text: 'Publicá tu catálogo y recibí pedidos por WhatsApp. También vas a poder comprar.' },
  ];
  return (
    <AuthShell title="Creá tu cuenta" subtitle="¿Cómo vas a usar Detoke?">
      <div className="grid gap-3">
        {options.map((o) => (
          <Link key={o.to} to={o.to} className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-primary"><o.icon className="size-5" /></span>
            <span>
              <span className="block font-semibold">{o.title}</span>
              <span className="block text-sm text-muted-foreground">{o.text}</span>
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">¿Ya tenés cuenta? <Link to="/login" className="font-semibold text-primary hover:underline">Ingresá</Link></p>
    </AuthShell>
  );
}

export default function Register() {
  const [params] = useSearchParams();
  const type = params.get('type');
  if (type === 'customer') return <CustomerRegister />;
  if (type === 'business' || params.get('step')) return <BusinessRegister />;
  return <ChooseAccount />;
}
