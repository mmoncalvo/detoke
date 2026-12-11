import { ArrowRight, Search, Store } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { openStatus } from '@shared/business';
import type { Business, BusinessCategory, Product } from '@shared/types';
import { BusinessCard, BusinessCardSkeleton } from '@/components/business/BusinessCard';
import { SafeImage } from '@/components/common/SafeImage';
import { ErrorState } from '@/components/common/States';
import { ScrollRow } from '@/components/common/ScrollRow';
import { ProductCard, ProductCardSkeleton } from '@/components/product/ProductCard';
import { ProductDialog } from '@/components/product/ProductDialog';
import { Button } from '@/components/ui/button';
import { useFetch } from '@/hooks/useFetch';
import { useTitle } from '@/hooks/useTitle';
import { categoryIcon } from '@/lib/category-icons';
import { Awning } from '@/components/common/Awning';
import { NO_AUTOFILL } from '@/components/ui/input';
import { HeroCollage } from '@/components/home/HeroCollage';
import { useCustomerLocation, useLocationPrompt } from '@/context/LocationContext';
import { sortByLocation } from '@shared/location';

function SectionHeader({ title, subtitle, to }: { title: string; subtitle?: string; to: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      <Button asChild variant="ghost" className="shrink-0 text-primary"><Link to={to}>Ver todo <ArrowRight /></Link></Button>
    </div>
  );
}

/** A printed photo on the table: thin cream border, rounded, soft shadow. */
const PHOTO = 'absolute rounded-2xl border-[5px] border-[#FBF7EE] object-cover shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)]';

export default function Home() {
  useTitle();
  useLocationPrompt();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const categories = useFetch<BusinessCategory[]>('/business-categories');
  const businesses = useFetch<Business[]>('/businesses');
  const products = useFetch<Product[]>('/products?featured=true');
  const [selected, setSelected] = useState<Product | null>(null);

  const { location } = useCustomerLocation();

  const { list, anyOpen, nearby } = useMemo(() => {
    // With a zone, the businesses around it (if there are a few), nearest first.
    const ranked = sortByLocation(businesses.data ?? [], location, (b) => b);
    const nearby = !!location && ranked.nearCount >= 3;
    const all = nearby ? ranked.items.slice(0, ranked.nearCount) : ranked.items;
    const open = all.filter((b) => openStatus(b.hours).isOpen);
    return { list: (open.length >= 3 ? open : all).slice(0, 8), anyOpen: open.length >= 3, nearby };
  }, [businesses.data, location]);

  const featured = useMemo(() => {
    // Random pick on every load, one product per business and per photo, so the shelf does not repeat itself.
    const seen = new Set<string>();
    const isNew = (key: string) => !seen.has(key) && !!seen.add(key);
    const shuffled = [...(products.data ?? [])];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    // With a zone: its own businesses first (still at random), then the nearest ones fill the shelf.
    return sortByLocation(shuffled, location, (p) => p.business).items.filter((p) => !seen.has(p.businessId) && isNew(p.images[0] ?? p.id) && isNew(p.businessId)).slice(0, 12);
  }, [products.data, location]);

  return (
    <>
      <section className="relative overflow-hidden bg-sidebar dark:bg-hero text-sidebar-accent-foreground dark:border dark:border-sidebar-border/60 dark:shadow-[0_24px_60px_-16px_rgb(0_0_0/0.4)]">
        <div className="noise-layer" aria-hidden />
        <Awning className="relative" />
        <div className="relative mx-auto grid max-w-page items-center gap-10 px-4 pb-16 pt-10 sm:pb-24 sm:pt-16 md:grid-cols-[minmax(0,1fr)_300px] md:gap-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_480px]">
          <div className="min-w-0 text-center md:text-left">
            <h1 className="relative mx-auto mt-4 max-w-2xl md:mx-0 text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl md:text-5xl lg:text-6xl xl:text-7xl">
              Todo el barrio, <span className="text-mustard block">de toque.</span>
            </h1>
            <p className="relative mx-auto mt-5 max-w-lg text-base text-sidebar-foreground sm:text-lg md:text-base md:mx-0 lg:text-lg">Mirá qué tienen hoy los comercios de tu zona y hacé tu pedido directo por WhatsApp.</p>
            <form
              className="relative mt-8 flex w-full cursor-text text-left md:max-w-xl items-center gap-2 rounded-xl bg-card border-2 border-input p-1.5 shadow-2xl shadow-black/25 "
              role="search"
              autoComplete="off"
              onSubmit={(e) => { e.preventDefault(); navigate(`/explorar?search=${encodeURIComponent(query)}`); }}
              onClick={(e) => {
                // Any empty spot of the box puts the cursor in the field.
                if (!(e.target as HTMLElement).closest('button')) document.getElementById('home-search')?.focus();
              }}
            >
              <label htmlFor="home-search" className="flex h-11 cursor-pointer items-center pl-2.5 pr-1">
                <Search className="size-5 shrink-0 text-muted-foreground" />
                <span className="sr-only">Buscar negocios</span>
              </label>
              <input
                id="home-search"
                type="text"
                name="detoke-home-query"
                {...NO_AUTOFILL}
                // Plain "off" (after the spread) is what Chrome and Safari honor for their history dropdown.
                autoComplete="off"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="¿Qué estás buscando?"
                className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
              />
              <Button type="submit" size="lg">Buscar</Button>
            </form>
            <div className="relative mt-4 flex flex-wrap justify-center gap-2 text-sm md:justify-start">
              <Link to="/explorar?open=true" className="rounded-full border border-sidebar-border px-3 py-1.5 text-sidebar-foreground transition-colors hover:border-mustard hover:text-sidebar-accent-foreground">Abierto ahora</Link>
              <Link to="/explorar?delivery=true" className="rounded-full border border-sidebar-border px-3 py-1.5 text-sidebar-foreground transition-colors hover:border-mustard hover:text-sidebar-accent-foreground">Con delivery</Link>
              <Link to="/explorar?tab=products" className="rounded-full border border-sidebar-border px-3 py-1.5 text-sidebar-foreground transition-colors hover:border-mustard hover:text-sidebar-accent-foreground">Ver productos</Link>
            </div>
            {/* Small screens: three photos overlapping, a reduced version of the collage. */}
            <div className="relative mx-auto mt-10 h-48 max-w-sm sm:h-60 sm:max-w-md md:hidden" aria-hidden>
              <SafeImage src="panaderia_cover.jpg" alt="" className={`${PHOTO} left-0 top-4 h-36 w-[42%] -rotate-6 sm:h-44`} />
              <SafeImage src="verduleria_cover.jpg" alt="" className={`${PHOTO} right-0 top-0 h-36 w-[42%] rotate-6 sm:h-44`} />
              <SafeImage src="pizza_napolitana.jpg" alt="" className={`${PHOTO} bottom-0 left-1/2 z-10 h-40 w-[48%] sm:h-48 -translate-x-1/2 rotate-[-2deg]`} />
            </div>
          </div>

          {/* Medium screens keep the side-by-side layout: the same collage, zoomed out to fit a narrower column. */}
          <HeroCollage className="hidden h-[440px] md:block md:[zoom:0.72] lg:[zoom:1]" />
        </div>
      </section>

      <div className="mx-auto max-w-page space-y-14 px-4 pt-8">
        <ScrollRow navLabel="Rubros" className="gap-2 py-1">
          {(categories.data ?? []).filter((c) => (c.businessCount ?? 0) > 0).map((category) => {
            const Icon = categoryIcon(category.icon);
            return (
              <Link key={category.id} to={`/explorar?category=${category.slug}`} className="flex shrink-0 items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium transition-colors hover:border-primary hover:text-primary">
                <Icon className="size-4" /> {category.name}
              </Link>
            );
          })}
        </ScrollRow>

        <section>
          <SectionHeader title={anyOpen ? `Abierto ahora${nearby ? ' cerca tuyo' : ''}` : nearby ? 'Negocios cerca tuyo' : 'Negocios del barrio'} subtitle={anyOpen ? 'Comercios que te atienden en este momento.' : 'A esta hora casi todos descansan, pero podés mirar sus catálogos.'} to={anyOpen ? '/explorar?open=true' : '/explorar'} />
          {businesses.error ? <ErrorState message={businesses.error} onRetry={businesses.reload} /> : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {businesses.loading ? Array.from({ length: 8 }, (_, i) => <BusinessCardSkeleton key={i} />) : list.map((b) => <BusinessCard key={b.id} business={b} />)}
            </div>
          )}
        </section>

        <section>
          <SectionHeader title="Lo más pedido" subtitle={location ? `Destacados de los comercios de ${location.locality} y alrededores.` : 'Una selección de los destacados de cada comercio.'} to="/explorar?tab=products" />
          {products.error ? <ErrorState message={products.error} onRetry={products.reload} /> : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
              {products.loading ? Array.from({ length: 6 }, (_, i) => <ProductCardSkeleton key={i} />) : featured.map((p) => p.business && <ProductCard key={p.id} product={p} business={p.business} showBusiness onOpen={() => setSelected(p)} />)}
            </div>
          )}
        </section>

        <section className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-accent p-7 text-accent-foreground sm:flex-row sm:items-center sm:p-10">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">¿Tenés un comercio?</h2>
            <p className="mt-1 max-w-lg">Publicá tu catálogo gratis en minutos y recibí los pedidos en tu WhatsApp, sin comisiones.</p>
          </div>
          <Button asChild size="lg" className="shrink-0"><Link to="/register?type=business"><Store /> Sumá tu negocio</Link></Button>
        </section>
      </div>

      <ProductDialog product={selected} onClose={() => setSelected(null)} />
    </>
  );
}
